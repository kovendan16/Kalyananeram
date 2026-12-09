const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { Session } = require('../models');
const { AppError, randomToken, sha256 } = require('../utils');

const ROTATION_GRACE_MS = 10 * 1000;

// Members and admins use separate token types, cookies, paths and lifetimes.
// A member token can never authenticate against /api/admin, and vice versa.
const KINDS = {
  user: { typ: 'access', cookie: 'kn_rt', path: '/api/auth', refreshTtlMs: env.jwt.refreshTtlDays * 86400 * 1000 },
  admin: { typ: 'admin', cookie: 'kn_art', path: '/api/admin/auth', refreshTtlMs: 12 * 3600 * 1000 },
};
const REFRESH_COOKIE = KINDS.user.cookie;
const ADMIN_REFRESH_COOKIE = KINDS.admin.cookie;

function signAccessToken(subject, kind = 'user') {
  return jwt.sign({ sub: String(subject._id), typ: KINDS[kind].typ }, env.jwt.accessSecret, {
    expiresIn: env.jwt.accessTtl,
    issuer: 'kalyana-neram',
  });
}

function verifyAccessToken(token, kind = 'user') {
  const payload = jwt.verify(token, env.jwt.accessSecret, { issuer: 'kalyana-neram' });
  if (payload.typ !== KINDS[kind].typ) throw new Error('wrong token type');
  return payload;
}

async function createSession(subject, req, family = randomToken(16), kind = 'user') {
  const token = randomToken(48);
  await Session.create({
    user: subject._id,
    kind,
    tokenHash: sha256(token),
    family,
    expiresAt: new Date(Date.now() + KINDS[kind].refreshTtlMs),
    userAgent: (req.get('user-agent') || '').slice(0, 300),
    ip: req.ip,
  });
  return token;
}

/** Rotates a refresh token. Reuse of an already-rotated token revokes the entire family. */
async function rotateSession(token, req, kind = 'user') {
  const invalid = new AppError(401, 'REFRESH_INVALID', 'Session expired. Please log in again.');
  if (!token) throw new AppError(401, 'NO_SESSION', 'Not logged in.');
  const session = await Session.findOne({ tokenHash: sha256(token) });
  if (!session || session.kind !== kind || session.expiresAt < new Date()) throw invalid;
  if (session.revokedAt) {
    // Grace window: two tabs refreshing at the same moment is a race, not theft. The losing tab
    // gets a 401, retries, and picks up the cookie the winning tab already stored.
    const justRotated = Date.now() - session.revokedAt.getTime() < ROTATION_GRACE_MS;
    if (session.revokedReason === 'rotated' && !justRotated) {
      await Session.updateMany(
        { family: session.family, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'reuse_detected' } }
      );
    }
    throw invalid;
  }
  session.revokedAt = new Date();
  session.revokedReason = 'rotated';
  await session.save();
  const next = await createSession({ _id: session.user }, req, session.family, kind);
  return { userId: session.user, token: next };
}

async function revokeSession(token, reason = 'logout') {
  if (!token) return;
  await Session.updateOne({ tokenHash: sha256(token), revokedAt: null }, { $set: { revokedAt: new Date(), revokedReason: reason } });
}

async function revokeAllSessions(subjectId, reason, kind = 'user') {
  await Session.updateMany({ user: subjectId, kind, revokedAt: null }, { $set: { revokedAt: new Date(), revokedReason: reason } });
}

function cookieOptions(kind) {
  return {
    httpOnly: true,
    secure: env.isProd,
    sameSite: env.isProd ? 'strict' : 'lax',
    path: KINDS[kind].path,
    maxAge: KINDS[kind].refreshTtlMs,
  };
}

function setRefreshCookie(res, token, kind = 'user') {
  res.cookie(KINDS[kind].cookie, token, cookieOptions(kind));
}
function clearRefreshCookie(res, kind = 'user') {
  const { maxAge, ...opts } = cookieOptions(kind);
  res.clearCookie(KINDS[kind].cookie, opts);
}

module.exports = {
  REFRESH_COOKIE,
  ADMIN_REFRESH_COOKIE,
  signAccessToken,
  verifyAccessToken,
  createSession,
  rotateSession,
  revokeSession,
  revokeAllSessions,
  setRefreshCookie,
  clearRefreshCookie,
};
