const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { User, MatrimonialProfile, OtpCode } = require('../models');
const otpService = require('../services/otp.service');
const tokens = require('../services/token.service');
const { syncAccountState } = require('../services/profile.service');
const { purgeAccount } = require('../services/account.service');
const { assertNotBanned } = require('../services/ban.service');
const { RELIGIONS } = require('../constants/options');
const { AppError, isEmail, normalizeEmail, normalizeMobile, maskEmail, maskMobile } = require('../utils');
const { TERMS_VERSION } = require('../constants/legal');

const BCRYPT_ROUNDS = env.isTest ? 4 : 12;
const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', 4);

const PROFILE_ID = /^kn[0-9a-z]{3,}$/i;

/** A member can be identified by email, mobile number or profile ID (KN001). */
async function findByIdentifier(identifier, { withPassword = false } = {}) {
  const id = String(identifier).trim();
  let query;
  if (isEmail(id)) query = { email: normalizeEmail(id) };
  else if (PROFILE_ID.test(id)) {
    const profile = await MatrimonialProfile.findOne({ profileCode: id.toUpperCase() }, { user: 1 }).lean();
    query = profile ? { _id: profile.user } : null;
  } else {
    const mobile = normalizeMobile(id);
    query = mobile ? { mobile } : null;
  }
  if (!query) return null;
  const q = User.findOne(query);
  return withPassword ? q.select('+passwordHash') : q;
}

/** Mobile OTP is mandatory; email is optional and can be verified later from Settings. */
const fullyVerified = (user) => Boolean(user.mobileVerifiedAt);

const verificationState = (user) => ({
  email: Boolean(user.emailVerifiedAt),
  mobile: Boolean(user.mobileVerifiedAt),
  hasEmail: Boolean(user.email),
  maskedEmail: user.email ? maskEmail(user.email) : null,
  maskedMobile: maskMobile(user.mobile),
});

async function issueSession(res, req, user) {
  const refresh = await tokens.createSession(user, req);
  tokens.setRefreshCookie(res, refresh);
  return tokens.signAccessToken(user);
}

async function profileSummary(userId) {
  const p = await MatrimonialProfile.findOne({ user: userId }).select('profileCode isPublished completedSteps completeness');
  return p ? { profileCode: p.profileCode, isPublished: p.isPublished, completedSteps: p.completedSteps, completeness: p.completeness } : null;
}

exports.register = async (req, res) => {
  const d = req.valid.body;
  await assertNotBanned({ email: d.email, mobile: d.mobile }, 'register');

  const conflicts = await User.find({ $or: [{ mobile: d.mobile }, ...(d.email ? [{ email: d.email }] : [])] });
  // An abandoned, never-verified registration should not lock someone out of their own email/mobile.
  const blocking = conflicts.filter((u) => u.status !== 'pending_verification' || u.emailVerifiedAt || u.mobileVerifiedAt);
  if (blocking.length) {
    const fields = {};
    if (d.email && blocking.some((u) => u.email === d.email)) fields.email = 'An account with this email already exists';
    if (blocking.some((u) => u.mobile === d.mobile)) fields.mobile = 'An account with this mobile number already exists';
    throw new AppError(409, 'ACCOUNT_EXISTS', 'An account already exists. Try logging in or resetting your password.', { fields });
  }
  if (conflicts.length) {
    const ids = conflicts.map((u) => u._id);
    await Promise.all([User.deleteMany({ _id: { $in: ids } }), MatrimonialProfile.deleteMany({ user: { $in: ids } }), OtpCode.deleteMany({ user: { $in: ids } })]);
  }

  const user = await User.create({
    fullName: d.fullName,
    email: d.email,
    mobile: d.mobile,
    passwordHash: await bcrypt.hash(d.password, BCRYPT_ROUNDS),
    dob: d.dob,
    gender: d.gender,
    maritalStatus: d.maritalStatus,
    religion: d.religion,
    community: d.community,
    location: d.location,
    profileCreatedBy: d.profileCreatedBy,
    consent: { termsVersion: TERMS_VERSION, acceptedAt: new Date() },
  });

  await MatrimonialProfile.create({
    user: user._id,
    gender: user.gender,
    dob: user.dob,
    profileCreatedBy: user.profileCreatedBy,
    physicalStatus: d.physicalStatus,
    displayName: user.fullName,
    maritalStatus: user.maritalStatus,
    religion: RELIGIONS.includes(user.religion) ? user.religion : undefined,
    community: user.community,
    city: user.location?.city,
    state: user.location?.state,
    country: user.location?.country,
    accountActive: false,
  });

  if (!env.otp.required) {
    // Verification temporarily off: account is usable immediately, but email/mobile stay UNverified.
    user.status = 'active';
    user.lastLoginAt = new Date();
    await user.save();
    await syncAccountState(user);
    const accessToken = await issueSession(res, req, user);
    return res.status(201).json({ next: 'profile', accessToken, user: user.toSelf(), profile: await profileSummary(user._id) });
  }

  // Only the mobile code is needed to activate; email can be verified later (optional).
  const mobileOtp = await otpService.issueOtp({ user, channel: 'mobile', destination: user.mobile, purpose: 'verify_mobile' });
  const emailOtp = {};

  res.status(201).json({
    next: 'verify',
    identifier: user.email || user.mobile,
    verification: verificationState(user),
    ...(env.devExposeOtp ? { devOtp: { email: emailOtp.devOtp, mobile: mobileOtp.devOtp } } : {}),
  });
};

exports.verifyOtp = async (req, res) => {
  const { identifier, channel, code } = req.valid.body;
  const user = await findByIdentifier(identifier);
  if (!user || ['deleted', 'banned'].includes(user.status)) throw new AppError(400, 'OTP_INVALID', 'The code is invalid or has expired.');

  const field = channel === 'email' ? 'emailVerifiedAt' : 'mobileVerifiedAt';
  if (!user[field]) {
    await otpService.consumeOtp({ user, purpose: `verify_${channel}`, code });
    user[field] = new Date();
  }
  let accessToken;
  if (user.status === 'pending_verification' && fullyVerified(user)) {
    user.status = 'active';
    user.lastLoginAt = new Date();
    await user.save();
    accessToken = await issueSession(res, req, user); // auto sign-in once fully verified
  } else {
    await user.save();
  }
  await syncAccountState(user);

  res.json({
    verification: verificationState(user),
    status: user.status,
    ...(accessToken ? { accessToken, user: user.toSelf(), profile: await profileSummary(user._id) } : {}),
  });
};

exports.resendOtp = async (req, res) => {
  const { identifier, channel } = req.valid.body;
  const user = await findByIdentifier(identifier);
  const field = channel === 'email' ? 'emailVerifiedAt' : 'mobileVerifiedAt';
  if (!user || user[field] || user.status !== 'pending_verification' || (channel === 'email' && !user.email)) return res.json({ sent: true });
  const r = await otpService.issueOtp({
    user,
    channel,
    destination: channel === 'email' ? user.email : user.mobile,
    purpose: `verify_${channel}`,
  });
  return res.json({ sent: true, ...r });
};

exports.login = async (req, res) => {
  const { identifier, password } = req.valid.body;
  const user = await findByIdentifier(identifier, { withPassword: true });
  const invalid = new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect profile ID, email, mobile or password.');

  if (!user || user.status === 'deleted') {
    await bcrypt.compare(password, DUMMY_HASH);
    throw invalid;
  }
  if (user.lockUntil && user.lockUntil > new Date()) {
    throw new AppError(429, 'ACCOUNT_LOCKED', 'Too many failed attempts. Try again in a few minutes or reset your password.');
  }
  if (!(await bcrypt.compare(password, user.passwordHash))) {
    user.failedLoginCount += 1;
    if (user.failedLoginCount >= MAX_FAILED_LOGINS) {
      user.lockUntil = new Date(Date.now() + LOCK_MINUTES * 60000);
      user.failedLoginCount = 0;
    }
    await user.save();
    throw invalid;
  }
  await completeLogin(req, res, user);
};

/** Shared by password and OTP login: account-state checks, then a new session. */
async function completeLogin(req, res, user) {
  user.failedLoginCount = 0;
  user.lockUntil = undefined;

  if (user.status === 'pending_verification' && !env.otp.required) {
    user.status = 'active'; // registered while verification was on, now switched off
  }
  if (user.status === 'pending_verification') {
    await user.save();
    throw new AppError(403, 'VERIFICATION_REQUIRED', 'Please verify your mobile number to continue.', {
      identifier: user.email || user.mobile,
      verification: verificationState(user),
    });
  }
  if (user.status === 'banned') throw new AppError(403, 'ACCOUNT_BANNED', 'This account has been permanently banned.');
  if (user.status === 'suspended') {
    if (user.statusUntil && user.statusUntil <= new Date()) {
      user.status = 'active';
      user.statusUntil = undefined;
      user.statusReason = undefined;
    } else {
      throw new AppError(403, 'ACCOUNT_SUSPENDED', 'This account is suspended.', { until: user.statusUntil || null });
    }
  }
  let reactivated = false;
  if (user.status === 'deactivated') {
    user.status = 'active';
    user.deactivatedAt = undefined;
    reactivated = true;
  }
  user.lastLoginAt = new Date();
  user.lastActiveAt = new Date();
  await user.save();
  await syncAccountState(user);

  const accessToken = await issueSession(res, req, user);
  res.json({ accessToken, user: user.toSelf(), profile: await profileSummary(user._id), reactivated });
}

const mobileOnly = (value) => {
  const mobile = isEmail(value) ? null : normalizeMobile(value);
  if (!mobile) throw new AppError(422, 'VALIDATION_FAILED', 'Enter a valid 10-digit mobile number.', { fields: { mobile: 'Enter a valid 10-digit mobile number' } });
  return mobile;
};

exports.requestLoginOtp = async (req, res) => {
  const mobile = mobileOnly(req.valid.body.mobile);
  const user = await User.findOne({ mobile });
  let extra = {};
  if (user && !['deleted', 'banned'].includes(user.status)) {
    extra = await otpService.issueOtp({ user, channel: 'mobile', destination: user.mobile, purpose: 'login' });
  }
  // Same response whether or not the number is registered.
  res.json({ sent: true, maskedMobile: maskMobile(mobile), ...extra });
};

exports.verifyLoginOtp = async (req, res) => {
  const mobile = mobileOnly(req.valid.body.mobile);
  const user = await User.findOne({ mobile });
  if (!user || ['deleted', 'banned'].includes(user.status)) throw new AppError(400, 'OTP_INVALID', 'The code is invalid or has expired.');
  if (user.lockUntil && user.lockUntil > new Date()) {
    throw new AppError(429, 'ACCOUNT_LOCKED', 'Too many failed attempts. Try again in a few minutes.');
  }
  await otpService.consumeOtp({ user, purpose: 'login', code: req.valid.body.code });
  if (!user.mobileVerifiedAt) user.mobileVerifiedAt = new Date(); // the code reached this number
  await completeLogin(req, res, user);
};

exports.refresh = async (req, res) => {
  try {
    const { userId, token } = await tokens.rotateSession(req.cookies[tokens.REFRESH_COOKIE], req);
    const user = await User.findById(userId);
    if (!user || !['active', 'restricted'].includes(user.status)) {
      await tokens.revokeSession(token, 'account_inactive');
      throw new AppError(401, 'REFRESH_INVALID', 'Session expired. Please log in again.');
    }
    tokens.setRefreshCookie(res, token);
    res.json({ accessToken: tokens.signAccessToken(user), user: user.toSelf(), profile: await profileSummary(user._id) });
  } catch (err) {
    tokens.clearRefreshCookie(res);
    throw err;
  }
};

exports.logout = async (req, res) => {
  await tokens.revokeSession(req.cookies[tokens.REFRESH_COOKIE]);
  tokens.clearRefreshCookie(res);
  res.status(204).end();
};

exports.logoutAll = async (req, res) => {
  await tokens.revokeAllSessions(req.user._id, 'logout_all');
  tokens.clearRefreshCookie(res);
  res.status(204).end();
};

exports.forgotPassword = async (req, res) => {
  const { identifier } = req.valid.body;
  const user = await findByIdentifier(identifier);
  let extra = {};
  if (user && !['deleted', 'banned'].includes(user.status)) {
    const channel = isEmail(identifier) ? 'email' : 'mobile';
    try {
      extra = await otpService.issueOtp({ user, channel, destination: channel === 'email' ? user.email : user.mobile, purpose: 'reset_password' });
    } catch (err) {
      if (err.code !== 'OTP_COOLDOWN') throw err;
    }
  }
  // Same response whether or not the account exists.
  res.json({ sent: true, ...extra });
};

exports.resetPassword = async (req, res) => {
  const { identifier, code, newPassword } = req.valid.body;
  const user = await findByIdentifier(identifier);
  if (!user || ['deleted', 'banned'].includes(user.status)) throw new AppError(400, 'OTP_INVALID', 'The code is invalid or has expired.');
  await otpService.consumeOtp({ user, purpose: 'reset_password', code });
  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  user.passwordChangedAt = new Date();
  user.mustChangePassword = false;
  user.failedLoginCount = 0;
  user.lockUntil = undefined;
  await user.save();
  await tokens.revokeAllSessions(user._id, 'password_reset');
  tokens.clearRefreshCookie(res);
  res.json({ reset: true });
};

exports.me = async (req, res) => {
  res.json({ user: req.user.toSelf(), profile: await profileSummary(req.user._id) });
};

// ---------- Account management ----------

async function assertPassword(userId, password) {
  const u = await User.findById(userId).select('+passwordHash');
  if (!(await bcrypt.compare(password, u.passwordHash))) {
    throw new AppError(401, 'INVALID_PASSWORD', 'Incorrect password.', { fields: { password: 'Incorrect password' } });
  }
  return u;
}

/** Logged-in member verifies mobile (if skipped earlier) or the optional email. */
exports.sendVerifyCode = async (req, res) => {
  const { channel } = req.valid.body;
  const user = await User.findById(req.user._id);
  const destination = channel === 'email' ? user.email : user.mobile;
  if (!destination) throw new AppError(400, 'NO_EMAIL', 'Add an email address first.');
  if (user[channel === 'email' ? 'emailVerifiedAt' : 'mobileVerifiedAt']) return res.json({ sent: false, verification: verificationState(user) });
  const r = await otpService.issueOtp({ user, channel, destination, purpose: `verify_${channel}` });
  res.json({ sent: true, masked: channel === 'email' ? maskEmail(destination) : maskMobile(destination), ...r });
};

exports.confirmVerifyCode = async (req, res) => {
  const { channel, code } = req.valid.body;
  const user = await User.findById(req.user._id);
  const field = channel === 'email' ? 'emailVerifiedAt' : 'mobileVerifiedAt';
  if (!user[field]) {
    await otpService.consumeOtp({ user, purpose: `verify_${channel}`, code });
    user[field] = new Date();
    await user.save();
    await syncAccountState(user);
  }
  res.json({ verification: verificationState(user), user: user.toSelf() });
};

/** Contact changed -> the team's "details verified" check needs a re-look. */
async function flagReview(userId) {
  await MatrimonialProfile.updateOne({ user: userId, 'verification.stage': { $nin: ['none', null] } }, { $set: { 'verification.reviewNeeded': true } });
}

async function assertContactFree(channel, value, userId) {
  const taken = await User.exists({ [channel]: value, _id: { $ne: userId }, status: { $ne: 'deleted' } });
  if (taken) throw new AppError(409, 'CONTACT_TAKEN', `Another account already uses this ${channel === 'email' ? 'email' : 'mobile number'}.`, { fields: { value: 'Already in use' } });
}

/** Step 1: password check, then a code goes to the NEW number/email. Nothing changes until it is confirmed. */
exports.changeContact = async (req, res) => {
  const { channel, value, password } = req.valid.body;
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await bcrypt.compare(password, user.passwordHash))) throw new AppError(401, 'INVALID_PASSWORD', 'Your current password is incorrect.', { fields: { password: 'Incorrect password' } });
  if (user[channel] === value) throw new AppError(400, 'SAME_CONTACT', `That is already your ${channel === 'email' ? 'email' : 'mobile number'}.`, { fields: { value: 'No change' } });
  await assertContactFree(channel, value, user._id);
  const r = await otpService.issueOtp({ user, channel, destination: value, purpose: `change_${channel}` });
  res.json({ sent: true, masked: channel === 'email' ? maskEmail(value) : maskMobile(value), ...r });
};

/** Step 2: the code proves the member owns the new number/email; it replaces the old one, already verified. */
exports.confirmContact = async (req, res) => {
  const { channel, code } = req.valid.body;
  const user = await User.findById(req.user._id);
  const otp = await otpService.consumeOtp({ user, purpose: `change_${channel}`, code });
  await assertContactFree(channel, otp.destination, user._id);
  user[channel] = otp.destination;
  user[channel === 'email' ? 'emailVerifiedAt' : 'mobileVerifiedAt'] = new Date();
  await user.save();
  await syncAccountState(user);
  await flagReview(user._id);
  res.json({ user: user.toSelf() });
};

/** Email is optional, so a member may remove it (mobile can only be replaced, never removed). */
exports.removeEmail = async (req, res) => {
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await bcrypt.compare(req.valid.body.password, user.passwordHash))) throw new AppError(401, 'INVALID_PASSWORD', 'Your current password is incorrect.', { fields: { password: 'Incorrect password' } });
  user.email = undefined;
  user.emailVerifiedAt = undefined;
  await user.save();
  await syncAccountState(user);
  res.json({ user: user.toSelf() });
};

exports.updateAlerts = async (req, res) => {
  const user = await User.findById(req.user._id);
  user.alerts = { ...(user.alerts?.toObject?.() || user.alerts || {}), ...req.valid.body };
  await user.save();
  res.json({ user: user.toSelf() });
};

exports.changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.valid.body;
  const user = await assertPassword(req.user._id, currentPassword);
  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  user.passwordChangedAt = new Date();
  user.mustChangePassword = false;
  await user.save();
  await tokens.revokeAllSessions(user._id, 'password_changed');
  const accessToken = await issueSession(res, req, user);
  res.json({ changed: true, accessToken });
};

exports.deactivate = async (req, res) => {
  const user = await assertPassword(req.user._id, req.valid.body.password);
  user.status = 'deactivated';
  user.deactivatedAt = new Date();
  user.statusReason = req.valid.body.reason;
  await user.save();
  await syncAccountState(user);
  await tokens.revokeAllSessions(user._id, 'deactivated');
  tokens.clearRefreshCookie(res);
  res.json({ status: 'deactivated' });
};

/**
 * Deletes the account: profile, preferences, photos (from storage too) and views are removed,
 * and PII on the user record is scrubbed so the email/mobile can be reused.
 */
exports.deleteAccount = async (req, res) => {
  const user = await assertPassword(req.user._id, req.valid.body.password);
  if (['suspended', 'banned'].includes(user.status)) {
    throw new AppError(403, 'DELETE_BLOCKED', 'Accounts under moderation review cannot be self-deleted. Please contact support.');
  }
  await purgeAccount(user, req.valid.body.reason);
  tokens.clearRefreshCookie(res);
  res.json({ status: 'deleted' });
};
