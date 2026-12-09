const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { Admin, AuditLog, User, MatrimonialProfile, PartnerPreference, ProfilePhoto, ProfileView, Session, ModerationAction, UserReport, BannedIdentifier, OtpCode, Interest, ContactCall } = require('../models');
const tokens = require('../services/token.service');
const { purgeAccount, setStatus } = require('../services/account.service');
const { recordBan, liftBan, assertNotBanned } = require('../services/ban.service');
const { serializePhoto, syncAccountState } = require('../services/profile.service');
const { RELIGIONS } = require('../constants/options');
const { audit } = require('../middleware/admin');
const { PERMISSIONS: P, ROLES, can } = require('../constants/permissions');
const { AppError, ageFromDob, escapeRegex, maskEmail, maskMobile } = require('../utils');

const BCRYPT_ROUNDS = env.isTest ? 4 : 12;
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', 4);
const DAY = 86400000;

// ---------------- Auth ----------------

async function issue(res, req, admin) {
  const refresh = await tokens.createSession(admin, req, undefined, 'admin');
  tokens.setRefreshCookie(res, refresh, 'admin');
  return tokens.signAccessToken(admin, 'admin');
}

exports.login = async (req, res) => {
  const { email, password } = req.valid.body;
  const admin = await Admin.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  const invalid = new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
  if (!admin) {
    await bcrypt.compare(password, DUMMY_HASH);
    throw invalid;
  }
  if (admin.lockUntil && admin.lockUntil > new Date()) throw new AppError(429, 'ACCOUNT_LOCKED', 'Too many failed attempts. Try again in 15 minutes.');
  if (!(await bcrypt.compare(password, admin.passwordHash))) {
    admin.failedLoginCount += 1;
    if (admin.failedLoginCount >= 5) {
      admin.lockUntil = new Date(Date.now() + 15 * 60000);
      admin.failedLoginCount = 0;
    }
    await admin.save();
    throw invalid;
  }
  if (admin.status !== 'active') throw new AppError(403, 'ADMIN_DISABLED', 'This admin account is disabled.');
  admin.failedLoginCount = 0;
  admin.lockUntil = undefined;
  admin.lastLoginAt = new Date();
  await admin.save();
  req.admin = admin;
  await audit(req, { action: 'admin.login', targetType: 'admin', targetId: admin._id, targetLabel: admin.email });
  res.json({ accessToken: await issue(res, req, admin), admin: admin.toSafe() });
};

exports.refresh = async (req, res) => {
  try {
    const { userId, token } = await tokens.rotateSession(req.cookies[tokens.ADMIN_REFRESH_COOKIE], req, 'admin');
    const admin = await Admin.findById(userId);
    if (!admin || admin.status !== 'active') throw new AppError(401, 'REFRESH_INVALID', 'Session expired. Please log in again.');
    tokens.setRefreshCookie(res, token, 'admin');
    res.json({ accessToken: tokens.signAccessToken(admin, 'admin'), admin: admin.toSafe() });
  } catch (err) {
    tokens.clearRefreshCookie(res, 'admin');
    throw err;
  }
};

exports.logout = async (req, res) => {
  await tokens.revokeSession(req.cookies[tokens.ADMIN_REFRESH_COOKIE]);
  tokens.clearRefreshCookie(res, 'admin');
  res.status(204).end();
};

exports.me = (req, res) => res.json({ admin: req.admin.toSafe() });

exports.changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.valid.body;
  const admin = await Admin.findById(req.admin._id).select('+passwordHash');
  if (!(await bcrypt.compare(currentPassword, admin.passwordHash))) {
    throw new AppError(401, 'INVALID_PASSWORD', 'Incorrect password.', { fields: { currentPassword: 'Incorrect password' } });
  }
  admin.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  admin.passwordChangedAt = new Date();
  await admin.save();
  await tokens.revokeAllSessions(admin._id, 'password_changed', 'admin');
  await audit(req, { action: 'admin.password_change', targetType: 'admin', targetId: admin._id, targetLabel: admin.email });
  res.json({ changed: true, accessToken: await issue(res, req, admin) });
};

// ---------------- Dashboard ----------------

exports.stats = async (_req, res) => {
  const now = Date.now();
  const today = new Date(new Date(now).toISOString().slice(0, 10));
  const start14 = new Date(today.getTime() - 13 * DAY);

  const week = new Date(now - 7 * DAY);
  const [interestsTotal, interests7, unlockedTotal, unlocked7, callsTotal, calls7] = await Promise.all([
    Interest.countDocuments({}),
    Interest.countDocuments({ createdAt: { $gte: week } }),
    Interest.countDocuments({ status: 'accepted' }),
    Interest.countDocuments({ status: 'accepted', respondedAt: { $gte: week } }),
    ContactCall.countDocuments({}),
    ContactCall.countDocuments({ createdAt: { $gte: week } }),
  ]);
  const vrows = await MatrimonialProfile.aggregate([{ $group: { _id: { $ifNull: ['$verification.stage', 'none'] }, n: { $sum: 1 } } }]);
  const vcount = Object.fromEntries(vrows.map((r) => [r._id, r.n]));
  const requested = await MatrimonialProfile.countDocuments({ 'verification.request.requestedAt': { $ne: null }, 'verification.stage': { $ne: 'consent_verified' } });
  const reviewNeeded = await MatrimonialProfile.countDocuments({ 'verification.reviewNeeded': true, 'verification.stage': { $ne: 'none' } });
  const [byStatus, new7, new30, active7, published, identity, selfie, hidden, gender, daily, openReports] = await Promise.all([
    User.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    User.countDocuments({ createdAt: { $gte: new Date(now - 7 * DAY) }, status: { $ne: 'deleted' } }),
    User.countDocuments({ createdAt: { $gte: new Date(now - 30 * DAY) }, status: { $ne: 'deleted' } }),
    User.countDocuments({ status: 'active', lastActiveAt: { $gte: new Date(now - 7 * DAY) } }),
    MatrimonialProfile.countDocuments({ isPublished: true }),
    MatrimonialProfile.countDocuments({ 'badges.identity': true }),
    MatrimonialProfile.countDocuments({ 'badges.selfie': true }),
    MatrimonialProfile.countDocuments({ hiddenFromDiscovery: true }),
    MatrimonialProfile.aggregate([{ $match: { isPublished: true, accountActive: true } }, { $group: { _id: '$gender', n: { $sum: 1 } } }]),
    User.aggregate([
      { $match: { createdAt: { $gte: start14 } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, n: { $sum: 1 } } },
    ]),
    UserReport.countDocuments({ status: { $in: ['submitted', 'under_review'] } }),
  ]);

  const status = Object.fromEntries(byStatus.map((s) => [s._id, s.n]));
  const dailyMap = new Map(daily.map((d) => [d._id, d.n]));
  const registrations = Array.from({ length: 14 }, (_, i) => {
    const date = new Date(start14.getTime() + i * DAY).toISOString().slice(0, 10);
    return { date, count: dailyMap.get(date) || 0 };
  });
  const total = Object.entries(status).reduce((sum, [k, n]) => (k === 'deleted' ? sum : sum + n), 0);

  res.json({
    users: {
      total,
      active: status.active || 0,
      pendingOtp: status.pending_verification || 0,
      deactivated: status.deactivated || 0,
      restricted: status.restricted || 0,
      suspended: status.suspended || 0,
      banned: status.banned || 0,
      deleted: status.deleted || 0,
      activeLast7Days: active7,
      newLast7Days: new7,
      newLast30Days: new30,
    },
    profiles: { published, identityVerified: identity, selfieVerified: selfie, hidden },
    gender: Object.fromEntries(gender.map((g) => [g._id, g.n])),
    registrations,
    // Modules not built yet report null so the UI can say so instead of showing a fake zero.
    verifications: { notStarted: vcount.none || 0, inProgress: vcount.in_progress || 0, detailsVerified: vcount.details_verified || 0, consentVerified: vcount.consent_verified || 0, reviewNeeded, requested },
    reports: { open: openReports },
    engagement: {
      interestsSent: interestsTotal,
      interestsSentLast7Days: interests7,
      contactsUnlocked: unlockedTotal,
      contactsUnlockedLast7Days: unlocked7,
      calls: callsTotal,
      callsLast7Days: calls7,
    },
    subscriptions: null, // Phase 5
  });
};

// ---------------- Members ----------------

const contact = (req, u) =>
  can(req.admin.role, P.USERS_CONTACT_VIEW) ? { email: u.email, mobile: u.mobile, contactMasked: false } : { email: u.email ? maskEmail(u.email) : undefined, mobile: maskMobile(u.mobile), contactMasked: true };

exports.listUsers = async (req, res) => {
  const { q, status, gender, from, to, verification, page, limit } = req.valid.query;
  const filter = {};
  if (status) filter.status = status;
  else filter.status = { $ne: 'deleted' };
  if (gender) filter.gender = gender; // female = brides, male = grooms
  if (from || to) {
    // Join date range, inclusive of the whole "to" day (dates are YYYY-MM-DD, IST).
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(`${from}T00:00:00+05:30`);
    if (to) filter.createdAt.$lte = new Date(`${to}T23:59:59.999+05:30`);
  }

  if (verification) {
    const vf = verification === 'requested' ? { 'verification.request.requestedAt': { $ne: null }, 'verification.stage': { $ne: 'consent_verified' } } : verification === 'review_needed' ? { 'verification.reviewNeeded': true, 'verification.stage': { $ne: 'none' } } : verification === 'none' ? { 'verification.stage': { $in: ['none', null] } } : { 'verification.stage': verification };
    const ids = await MatrimonialProfile.find(vf).distinct('user');
    filter._id = { $in: ids };
  }

  if (q) {
    const term = q.trim();
    const or = [{ fullName: new RegExp(escapeRegex(term), 'i') }, { email: new RegExp(escapeRegex(term), 'i') }];
    const digits = term.replace(/\D/g, '');
    if (digits.length >= 4) or.push({ mobile: new RegExp(escapeRegex(digits)) });
    if (/^KN\d{3,}$/i.test(term)) {
      const p = await MatrimonialProfile.findOne({ profileCode: term.toUpperCase() }).select('user');
      if (p) or.push({ _id: p.user });
    }
    filter.$or = or;
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments(filter),
  ]);
  const profiles = await MatrimonialProfile.find({ user: { $in: users.map((u) => u._id) } }).select('user profileCode isPublished completeness badges hiddenFromDiscovery verification.stage verification.reviewNeeded verification.request.requestedAt');
  const pmap = new Map(profiles.map((p) => [String(p.user), p]));

  res.json({
    items: users.map((u) => {
      const p = pmap.get(String(u._id));
      return {
        id: u._id,
        fullName: u.fullName,
        ...contact(req, u),
        gender: u.gender,
        age: ageFromDob(u.dob),
        city: u.location?.city,
        status: u.status,
        createdAt: u.createdAt,
        lastActiveAt: u.lastActiveAt,
        profile: p ? { profileCode: p.profileCode, isPublished: p.isPublished, completeness: p.completeness, badges: p.badges, hidden: p.hiddenFromDiscovery, verificationStage: p.verification?.stage || 'none', reviewNeeded: Boolean(p.verification?.reviewNeeded), verificationRequested: Boolean(p.verification?.request?.requestedAt) } : null,
      };
    }),
    total,
    page,
    limit,
    hasMore: page * limit < total,
  });
};

async function loadUser(id) {
  const user = await User.findById(id);
  if (!user) throw new AppError(404, 'NOT_FOUND', 'Member not found.');
  return user;
}

/** Interests, unlocked contacts and calls for one member (admin view). */
async function memberActivity(userId) {
  const count = (filter) => Interest.countDocuments(filter);
  const byStatus = async (field) => {
    const rows = await Interest.aggregate([{ $match: { [field]: userId } }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
    const m = Object.fromEntries(rows.map((r) => [r._id, r.n]));
    return { total: rows.reduce((s, r) => s + r.n, 0), pending: m.pending || 0, accepted: m.accepted || 0, declined: m.declined || 0, withdrawn: m.withdrawn || 0 };
  };
  const [sent, received, unlocked, callsMade, callsReceived, connections, calls] = await Promise.all([
    byStatus('from'),
    byStatus('to'),
    count({ status: 'accepted', $or: [{ from: userId }, { to: userId }] }),
    ContactCall.countDocuments({ from: userId }),
    ContactCall.countDocuments({ to: userId }),
    Interest.find({ status: 'accepted', $or: [{ from: userId }, { to: userId }] }).sort({ respondedAt: -1 }).limit(20).lean(),
    ContactCall.find({ $or: [{ from: userId }, { to: userId }] }).sort({ createdAt: -1 }).limit(20).lean(),
  ]);
  const otherIds = [...connections.map((c) => (String(c.from) === String(userId) ? c.to : c.from)), ...calls.map((c) => (String(c.from) === String(userId) ? c.to : c.from))];
  const profiles = await MatrimonialProfile.find({ user: { $in: otherIds } }).select('user profileCode displayName').lean();
  const who = (id) => {
    const p = profiles.find((x) => String(x.user) === String(id));
    return p ? { userId: String(id), profileCode: p.profileCode, name: p.displayName } : { userId: String(id), profileCode: null, name: 'Deleted member' };
  };
  return {
    interestsSent: sent,
    interestsReceived: received,
    contactsUnlocked: unlocked,
    callsMade,
    callsReceived,
    connections: connections.map((c) => {
      const mine = String(c.from) === String(userId);
      return { member: who(mine ? c.to : c.from), direction: mine ? 'sent' : 'received', since: c.respondedAt || c.updatedAt };
    }),
    recentCalls: calls.map((c) => {
      const out = String(c.from) === String(userId);
      return { member: who(out ? c.to : c.from), direction: out ? 'outgoing' : 'incoming', at: c.createdAt };
    }),
  };
}

exports.getUser = async (req, res) => {
  const user = await loadUser(req.valid.params.id);
  const [profile, prefs, photos, history, viewsReceived, activeSessions] = await Promise.all([
    MatrimonialProfile.findOne({ user: user._id }),
    PartnerPreference.findOne({ user: user._id }),
    ProfilePhoto.find({ user: user._id }).sort({ order: 1 }),
    ModerationAction.find({ user: user._id }).sort({ createdAt: -1 }).limit(50).populate('admin', 'name role'),
    ProfileView.countDocuments({ viewed: user._id }),
    Session.countDocuments({ user: user._id, kind: 'user', revokedAt: null, expiresAt: { $gt: new Date() } }),
  ]);
  // Moderation access is logged: every time an admin opens a member record, it's in the audit trail.
  await audit(req, { action: 'user.view', targetType: 'user', targetId: user._id, targetLabel: profile?.profileCode || user.fullName });

  const p = profile?.toObject();
  if (p) {
    delete p.__v;
    delete p.communityKey;
    delete p.cityKey;
  }
  res.json({
    user: {
      id: user._id,
      fullName: user.fullName,
      ...contact(req, user),
      dob: user.dob,
      age: ageFromDob(user.dob),
      gender: user.gender,
      maritalStatus: user.maritalStatus,
      profileCreatedBy: user.profileCreatedBy,
      location: user.location,
      community: user.community,
      emailVerified: Boolean(user.emailVerifiedAt),
      mobileVerified: Boolean(user.mobileVerifiedAt),
      status: user.status,
      statusReason: user.statusReason,
      statusUntil: user.statusUntil,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
      lastActiveAt: user.lastActiveAt,
    },
    profile: p || null,
    preferences: prefs ? prefs.toObject() : null,
    photos: photos.map((ph) => ({ ...serializePhoto(ph, { isOwner: true, isConnected: true }), moderationStatus: ph.moderationStatus })),
    history: history.map((h) => ({
      id: h._id,
      action: h.action,
      reason: h.reason,
      previousStatus: h.previousStatus,
      newStatus: h.newStatus,
      until: h.until,
      admin: h.admin ? { name: h.admin.name, role: ROLES[h.admin.role]?.label } : null,
      createdAt: h.createdAt,
    })),
    stats: { viewsReceived, activeSessions },
    activity: await memberActivity(user._id),
    verification: profile ? await verificationView(profile, can(req.admin.role, P.USERS_CONTACT_VIEW)) : null,
    ban:
      user.status === 'banned'
        ? await BannedIdentifier.find({ user: user._id })
            .lean()
            .then((rows) => ({ attempts: rows.reduce((s, r) => s + (r.attempts?.length || 0), 0), blocks: rows.map((r) => r.kind) }))
        : null,
    createdByAdmin: Boolean(user.createdByAdmin),
  });
};

// ---------------- Manual verification (yellow -> blue -> green) ----------------

const STAGE_LABEL = { none: 'Not verified', in_progress: 'Verification in progress', details_verified: 'Details verified', consent_verified: 'Marriage consent verified' };

/** Stage follows from the checks: blue needs contact + photo + details; green additionally needs consent. */
function stageFor({ started, checks }) {
  const blue = checks.contact && checks.photo && checks.details;
  if (blue && checks.consent) return 'consent_verified';
  if (blue) return 'details_verified';
  if (started || checks.contact || checks.photo || checks.details) return 'in_progress';
  return 'none';
}

exports.setVerification = async (req, res) => {
  const user = await loadUser(req.valid.params.id);
  const profile = await MatrimonialProfile.findOne({ user: user._id });
  if (!profile) throw new AppError(409, 'NO_PROFILE', 'This member has not created a profile yet.');
  const { started, checks, note } = req.valid.body;
  if (checks.consent && !(checks.contact && checks.photo && checks.details)) {
    throw new AppError(422, 'VERIFY_ORDER', 'Verify contact, photo and details (blue) before confirming marriage consent (green).');
  }
  const before = profile.verification?.stage || 'none';
  const stage = stageFor({ started, checks });
  profile.verification = profile.verification || {};
  profile.verification.stage = stage;
  profile.verification.checks = checks;
  if (note !== undefined) profile.verification.note = note;
  profile.verification.reviewNeeded = false;
  profile.verification.updatedBy = req.admin._id;
  profile.verification.updatedAt = new Date();
  profile.verification.history = [{ stage, checks, note, by: req.admin._id, at: new Date() }, ...(profile.verification.history || [])].slice(0, 50);
  await profile.save();
  await audit(req, { action: 'user.verification', targetType: 'user', targetId: user._id, targetLabel: profile.profileCode, metadata: { before, after: stage, checks } });
  res.json({ verification: await verificationView(profile, can(req.admin.role, P.USERS_CONTACT_VIEW)) });
};

async function verificationView(profile, showContact = true) {
  const v = profile.verification || {};
  const ids = [...new Set((v.history || []).map((h) => String(h.by)).filter(Boolean))];
  const admins = await Admin.find({ _id: { $in: ids } }).select('name role').lean();
  const name = (id) => admins.find((a) => String(a._id) === String(id))?.name || 'Admin';
  return {
    stage: v.stage || 'none',
    label: STAGE_LABEL[v.stage || 'none'],
    checks: { contact: Boolean(v.checks?.contact), photo: Boolean(v.checks?.photo), details: Boolean(v.checks?.details), consent: Boolean(v.checks?.consent) },
    note: v.note || '',
    reviewNeeded: Boolean(v.reviewNeeded),
    request: v.request?.requestedAt
      ? { requestedAt: v.request.requestedAt, managedBy: v.request.managedBy, candidateMobile: showContact ? v.request.candidateMobile : maskMobile(v.request.candidateMobile), contactMasked: !showContact, bestTime: v.request.bestTime, message: v.request.message }
      : null,
    updatedAt: v.updatedAt || null,
    history: (v.history || []).map((h) => ({ stage: h.stage, label: STAGE_LABEL[h.stage], checks: h.checks, note: h.note, by: name(h.by), at: h.at })),
  };
}

const NEXT_STATUS = { restrict: 'restricted', suspend: 'suspended', ban: 'banned' };

exports.moderateUser = async (req, res) => {
  const { action, reason, durationDays, reportId } = req.valid.body;
  const user = await loadUser(req.valid.params.id);
  if (user.status === 'deleted') throw new AppError(409, 'USER_DELETED', 'This account has been deleted.');
  const touchesBan = action === 'ban' || (action === 'restore' && user.status === 'banned');
  if (touchesBan && !can(req.admin.role, P.USERS_BAN)) throw new AppError(403, 'FORBIDDEN', "Your role doesn't allow bans.");

  const previousStatus = user.status;
  let until;
  if (action === 'restore') {
    if (!['restricted', 'suspended', 'banned'].includes(user.status)) throw new AppError(409, 'NOT_RESTRICTED', 'This account has no restriction to lift.');
    if (user.status === 'banned') await liftBan(user._id);
    await setStatus(user, user.mobileVerifiedAt ? 'active' : 'pending_verification');
  } else if (action !== 'warn') {
    if (user.status === 'banned' && action !== 'ban') throw new AppError(409, 'ALREADY_BANNED', 'Restore the account before applying a different action.');
    until = action === 'suspend' && durationDays ? new Date(Date.now() + durationDays * DAY) : undefined;
    await setStatus(user, NEXT_STATUS[action], { reason, until });
    if (action === 'ban') await recordBan(user, { adminId: req.admin._id, reason }); // block re-registration with same email/mobile
  }

  const report = reportId ? await require('./report.controller').linkModeration(req, reportId, user, action) : null;
  await ModerationAction.create({ user: user._id, admin: req.admin._id, action, reason, previousStatus, newStatus: user.status, until, report: report?._id });
  const profile = await MatrimonialProfile.findOne({ user: user._id }).select('profileCode');
  await audit(req, {
    action: `user.${action}`,
    targetType: 'user',
    targetId: user._id,
    targetLabel: profile?.profileCode || user.fullName,
    reason,
    metadata: { previousStatus, newStatus: user.status, ...(until ? { until } : {}), ...(report ? { reportId: report.reportId } : {}) },
  });
  res.json({ status: user.status, statusUntil: user.statusUntil || null });
};

exports.deleteUser = async (req, res) => {
  const { reason } = req.valid.body;
  const user = await loadUser(req.valid.params.id);
  if (user.status === 'deleted') throw new AppError(409, 'USER_DELETED', 'This account is already deleted.');
  const profile = await MatrimonialProfile.findOne({ user: user._id }).select('profileCode');
  const label = profile?.profileCode || user.fullName;
  const previousStatus = user.status;
  await purgeAccount(user, reason);
  await ModerationAction.create({ user: user._id, admin: req.admin._id, action: 'delete', reason, previousStatus, newStatus: 'deleted' });
  await audit(req, { action: 'user.delete', targetType: 'user', targetId: user._id, targetLabel: label, reason, metadata: { previousStatus } });
  res.json({ status: 'deleted' });
};

/** Readable temporary password: no look-alike characters, always has letters and digits. */
function temporaryPassword() {
  const letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const pick = (set, n) => Array.from(require('crypto').randomBytes(n), (b) => set[b % set.length]).join('');
  return `${pick(letters, 4)}-${pick(digits, 4)}-${pick(letters, 4)}`;
}

/**
 * Sets a temporary password for a member (support / account recovery). The member is signed out everywhere
 * and asked to choose a new password after logging in. The password is returned ONCE and never logged.
 */
/** Staff correct a member's details. Changed contacts are unverified (staff typed them) and sessions stay. */
exports.editUser = async (req, res) => {
  const { reason, fullName, displayName, email, mobile, city, state, community } = req.valid.body;
  const user = await loadUser(req.valid.params.id);
  if (user.status === 'deleted') throw new AppError(409, 'USER_DELETED', 'This account has been deleted.');
  const profile = await MatrimonialProfile.findOne({ user: user._id });
  const changed = [];

  for (const [field, value] of [['email', email], ['mobile', mobile]]) {
    if (value === undefined) continue;
    const next = value || undefined;
    if ((user[field] || undefined) === next) continue;
    if (!next && field === 'mobile') throw new AppError(422, 'MOBILE_REQUIRED', 'Mobile number is required.');
    if (next && (await User.exists({ [field]: next, _id: { $ne: user._id }, status: { $ne: 'deleted' } }))) {
      throw new AppError(409, 'CONTACT_TAKEN', `Another account already uses this ${field}.`, { fields: { [field]: 'Already in use' } });
    }
    user[field] = next;
    user[field === 'email' ? 'emailVerifiedAt' : 'mobileVerifiedAt'] = undefined; // staff-entered: not verified
    changed.push(field);
  }
  if (fullName !== undefined && fullName !== user.fullName) {
    user.fullName = fullName;
    changed.push('fullName');
  }
  const loc = { ...(user.location?.toObject?.() || user.location || {}) };
  if (city !== undefined && city !== loc.city) (loc.city = city), changed.push('city');
  if (state !== undefined && state !== loc.state) (loc.state = state), changed.push('state');
  user.location = loc;
  if (community !== undefined && community !== user.community) (user.community = community), changed.push('community');
  if (!changed.length && (displayName === undefined || displayName === profile?.displayName)) throw new AppError(400, 'NO_CHANGES', 'Nothing was changed.');
  await user.save();

  if (profile) {
    if (displayName !== undefined && displayName !== profile.displayName) (profile.displayName = displayName), changed.push('displayName');
    if (changed.includes('city')) profile.city = city;
    if (changed.includes('state')) profile.state = state;
    if (changed.includes('community')) profile.community = community;
    if ((changed.includes('email') || changed.includes('mobile')) && profile.verification?.stage && profile.verification.stage !== 'none') profile.verification.reviewNeeded = true;
    await profile.save();
  }
  await syncAccountState(user);
  // contact values are never written to the audit log - only which fields changed
  await audit(req, { action: 'user.edit', targetType: 'user', targetId: user._id, targetLabel: profile?.profileCode || user.fullName, reason, metadata: { fields: changed } });
  res.json({ ok: true, changed });
};

exports.resetUserPassword = async (req, res) => {
  const { reason, password: typed } = req.valid.body;
  const user = await loadUser(req.valid.params.id);
  if (user.status === 'deleted') throw new AppError(409, 'USER_DELETED', 'This account has been deleted.');
  const temp = typed || temporaryPassword();
  user.passwordHash = await bcrypt.hash(temp, BCRYPT_ROUNDS);
  user.passwordChangedAt = new Date();
  user.mustChangePassword = true;
  user.failedLoginCount = 0;
  user.lockUntil = undefined;
  await user.save();
  await tokens.revokeAllSessions(user._id, 'admin_password_reset');
  const profile = await MatrimonialProfile.findOne({ user: user._id }).select('profileCode');
  await audit(req, {
    action: 'user.password_reset',
    targetType: 'user',
    targetId: user._id,
    targetLabel: profile?.profileCode || user.fullName,
    reason,
    metadata: { method: typed ? 'typed_by_admin' : 'generated' }, // never the password itself
  });
  res.json({ temporaryPassword: temp, generated: !typed });
};

/**
 * Assisted registration: staff create a member account (e.g. a family registering at the office).
 * The account is active with a one-time temporary password; the member completes the profile after logging in.
 * Email/mobile are NOT marked verified - staff entered them, nothing was checked.
 */
exports.createMember = async (req, res) => {
  const d = req.valid.body;
  await assertNotBanned({ email: d.email, mobile: d.mobile }, 'admin_create');

  const conflicts = await User.find({ $or: [{ mobile: d.mobile }, ...(d.email ? [{ email: d.email }] : [])] });
  const blocking = conflicts.filter((u) => u.status !== 'pending_verification' || u.emailVerifiedAt || u.mobileVerifiedAt);
  if (blocking.length) {
    const fields = {};
    if (d.email && blocking.some((u) => u.email === d.email)) fields.email = 'An account with this email already exists';
    if (blocking.some((u) => u.mobile === d.mobile)) fields.mobile = 'An account with this mobile number already exists';
    throw new AppError(409, 'ACCOUNT_EXISTS', 'A member with these details already exists.', { fields });
  }
  if (conflicts.length) {
    const ids = conflicts.map((u) => u._id);
    await Promise.all([User.deleteMany({ _id: { $in: ids } }), MatrimonialProfile.deleteMany({ user: { $in: ids } }), OtpCode.deleteMany({ user: { $in: ids } })]);
  }

  const temp = d.password || temporaryPassword();
  const user = await User.create({
    fullName: d.fullName,
    email: d.email,
    mobile: d.mobile,
    passwordHash: await bcrypt.hash(temp, BCRYPT_ROUNDS),
    dob: d.dob,
    gender: d.gender,
    maritalStatus: d.maritalStatus,
    religion: d.religion,
    community: d.community,
    location: d.location,
    profileCreatedBy: d.profileCreatedBy,
    status: 'active',
    mustChangePassword: true,
    createdByAdmin: req.admin._id,
  });
  const profile = await MatrimonialProfile.create({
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
  });
  await syncAccountState(user);
  await audit(req, { action: 'user.create', targetType: 'user', targetId: user._id, targetLabel: profile.profileCode, metadata: { profileCreatedBy: user.profileCreatedBy } });
  res.status(201).json({ user: { id: user._id, fullName: user.fullName }, profileCode: profile.profileCode, temporaryPassword: temp, generated: !d.password });
};

/** Banned accounts with re-registration attempts (blocked sign-ups using the same email/mobile). */
exports.listBanned = async (_req, res) => {
  const rows = await BannedIdentifier.find().lean();
  const byUser = new Map();
  for (const r of rows) {
    const k = String(r.user);
    const e = byUser.get(k) || { userId: r.user, reason: r.reason, bannedBy: r.bannedBy, bannedAt: r.bannedAt, kinds: [], attempts: [] };
    e.kinds.push(r.kind);
    e.attempts.push(...(r.attempts || []));
    if (r.bannedAt > e.bannedAt) e.bannedAt = r.bannedAt;
    byUser.set(k, e);
  }
  const ids = [...byUser.values()].map((e) => e.userId);
  const [users, profiles, admins] = await Promise.all([
    User.find({ _id: { $in: ids } }).select('fullName status gender').lean(),
    MatrimonialProfile.find({ user: { $in: ids } }).select('user profileCode').lean(),
    Admin.find({ _id: { $in: [...byUser.values()].map((e) => e.bannedBy).filter(Boolean) } }).select('name').lean(),
  ]);
  const U = new Map(users.map((u) => [String(u._id), u]));
  const P = new Map(profiles.map((p) => [String(p.user), p.profileCode]));
  const A = new Map(admins.map((a) => [String(a._id), a.name]));
  const items = [...byUser.values()]
    .map((e) => {
      const u = U.get(String(e.userId));
      const sorted = e.attempts.map((a) => new Date(a.at)).sort((x, y) => y - x);
      return {
        userId: e.userId,
        fullName: u?.fullName || 'Unknown',
        status: u?.status || 'deleted',
        gender: u?.gender,
        profileCode: P.get(String(e.userId)) || null,
        reason: e.reason,
        bannedBy: A.get(String(e.bannedBy)) || null,
        bannedAt: e.bannedAt,
        blocks: e.kinds, // which identifiers are blocked
        attempts: sorted.length,
        lastAttemptAt: sorted[0] || null,
      };
    })
    .sort((a, b) => new Date(b.bannedAt) - new Date(a.bannedAt));
  res.json({ items, totalAttempts: items.reduce((s, i) => s + i.attempts, 0) });
};

// ---------------- Admin team ----------------

exports.listAdmins = async (_req, res) => {
  const admins = await Admin.find().sort({ createdAt: 1 });
  res.json({ items: admins.map((a) => a.toSafe()), roles: Object.entries(ROLES).map(([key, r]) => ({ key, label: r.label, permissions: r.permissions })) });
};

exports.createAdmin = async (req, res) => {
  const { name, email, role, password } = req.valid.body;
  if (await Admin.exists({ email })) throw new AppError(409, 'ADMIN_EXISTS', 'An admin with this email already exists.', { fields: { email: 'Already in use' } });
  const admin = await Admin.create({ name, email, role, passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS), createdBy: req.admin._id });
  await audit(req, { action: 'admin.create', targetType: 'admin', targetId: admin._id, targetLabel: admin.email, metadata: { role } });
  res.status(201).json({ admin: admin.toSafe() });
};

exports.updateAdmin = async (req, res) => {
  const { role, status } = req.valid.body;
  const admin = await Admin.findById(req.valid.params.id);
  if (!admin) throw new AppError(404, 'NOT_FOUND', 'Admin not found.');
  if (String(admin._id) === String(req.admin._id)) throw new AppError(409, 'SELF_CHANGE', "You can't change your own role or status.");

  const losingSuper = admin.role === 'super_admin' && admin.status === 'active' && ((role && role !== 'super_admin') || status === 'disabled');
  if (losingSuper && (await Admin.countDocuments({ role: 'super_admin', status: 'active' })) <= 1) {
    throw new AppError(409, 'LAST_SUPER_ADMIN', 'At least one active Super Admin is required.');
  }
  const before = { role: admin.role, status: admin.status };
  if (role) admin.role = role;
  if (status) admin.status = status;
  await admin.save();
  if (status === 'disabled' || (role && role !== before.role)) await tokens.revokeAllSessions(admin._id, 'admin_changed', 'admin');
  await audit(req, { action: 'admin.update', targetType: 'admin', targetId: admin._id, targetLabel: admin.email, metadata: { before, after: { role: admin.role, status: admin.status } } });
  res.json({ admin: admin.toSafe() });
};

// ---------------- Audit ----------------

exports.listAudit = async (req, res) => {
  const { action, targetId, actor, page, limit } = req.valid.query;
  const filter = {};
  if (action) filter.action = new RegExp(`^${escapeRegex(action)}`);
  if (targetId) filter.targetId = targetId;
  if (actor) filter.actor = actor;
  const [items, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    AuditLog.countDocuments(filter),
  ]);
  res.json({
    items: items.map((a) => ({
      id: a._id,
      action: a.action,
      actorEmail: a.actorEmail,
      actorRole: ROLES[a.actorRole]?.label || a.actorRole,
      targetType: a.targetType,
      targetId: a.targetId,
      targetLabel: a.targetLabel,
      reason: a.reason,
      metadata: a.metadata,
      ip: a.ip,
      createdAt: a.createdAt,
    })),
    total,
    page,
    limit,
    hasMore: page * limit < total,
  });
};
