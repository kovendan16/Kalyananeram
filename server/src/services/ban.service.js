const env = require('../config/env');
const { BannedIdentifier } = require('../models');
const { AppError, hmac, normalizeEmail } = require('../utils');

const keyOf = (kind, value) => hmac(env.otp.pepper, `ban:${kind}:${kind === 'email' ? normalizeEmail(value) : value}`);

/** Remember a banned member's email + mobile (hashed). Call when an account is banned. */
async function recordBan(user, { adminId, reason }) {
  for (const [kind, value] of [
    ['email', user.email],
    ['mobile', user.mobile],
  ]) {
    if (!value || String(value).startsWith('deleted-')) continue;
    await BannedIdentifier.updateOne(
      { kind, hash: keyOf(kind, value) },
      { $set: { user: user._id, reason, bannedBy: adminId, bannedAt: new Date() } },
      { upsert: true }
    );
  }
}

/** Forget a member's banned identifiers. Call when a ban is lifted. */
async function liftBan(userId) {
  await BannedIdentifier.deleteMany({ user: userId });
}

/**
 * Blocks registration with a banned email or mobile and records the attempt for admins.
 * The message is deliberately generic (doesn't confirm a ban to whoever is trying).
 */
async function assertNotBanned({ email, mobile }, via) {
  const keys = [];
  if (email) keys.push({ kind: 'email', hash: keyOf('email', email) });
  if (mobile) keys.push({ kind: 'mobile', hash: keyOf('mobile', mobile) });
  if (!keys.length) return;
  const hits = await BannedIdentifier.find({ $or: keys });
  if (!hits.length) return;
  await BannedIdentifier.updateMany({ _id: { $in: hits.map((h) => h._id) } }, { $push: { attempts: { at: new Date(), via } } });
  throw new AppError(403, 'REGISTRATION_BLOCKED', "We can't create an account with these details. Please contact support.");
}

module.exports = { recordBan, liftBan, assertNotBanned };
