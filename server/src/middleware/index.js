const rateLimit = require('express-rate-limit');
const env = require('../config/env');
const { User, MatrimonialProfile } = require('../models');
const { verifyAccessToken } = require('../services/token.service');
const { AppError } = require('../utils');

const ACTIVITY_THROTTLE_MS = 5 * 60 * 1000;

/** Verifies the Bearer access token and loads req.user. */
async function requireAuth(req, _res, next) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(new AppError(401, 'AUTH_REQUIRED', 'Please log in.'));
  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    return next(new AppError(401, 'TOKEN_INVALID', 'Your session has expired.'));
  }
  const user = await User.findById(payload.sub);
  if (!user) return next(new AppError(401, 'TOKEN_INVALID', 'Your session has expired.'));
  // Tokens issued before a password change are rejected.
  if (user.passwordChangedAt && payload.iat * 1000 < user.passwordChangedAt.getTime() - 1000) {
    return next(new AppError(401, 'TOKEN_INVALID', 'Your session has expired.'));
  }
  req.user = user;

  const now = Date.now();
  if (user.status === 'active' && (!user.lastActiveAt || now - user.lastActiveAt.getTime() > ACTIVITY_THROTTLE_MS)) {
    const at = new Date(now);
    User.updateOne({ _id: user._id }, { $set: { lastActiveAt: at } }).catch(() => {});
    MatrimonialProfile.updateOne({ user: user._id }, { $set: { lastActiveAt: at } }).catch(() => {});
  }
  return next();
}

/**
 * Only fully-verified, active accounts may use member features. "restricted" members (admin action)
 * can still log in and browse but are hidden from discovery; Phase 3 also blocks their interests/messages.
 */
function requireActive(req, _res, next) {
  if (!['active', 'restricted'].includes(req.user.status)) {
    return next(new AppError(403, 'ACCOUNT_NOT_ACTIVE', `Your account is ${req.user.status.replace('_', ' ')}.`, { status: req.user.status }));
  }
  return next();
}

/** Browsing other members requires your own published profile (reciprocity + anti-scraping). */
async function requirePublishedProfile(req, _res, next) {
  const profile = await MatrimonialProfile.findOne({ user: req.user._id });
  if (!profile || !profile.isPublished) {
    return next(new AppError(403, 'PROFILE_INCOMPLETE', 'Complete your profile to browse matches.'));
  }
  req.profile = profile;
  return next();
}

/** zod validation. Parsed values land on req.valid.{body,query,params}; unknown keys are stripped. */
const validate = (schemas) => (req, _res, next) => {
  req.valid = req.valid || {}; // validators can be chained (e.g. params, then body)
  for (const part of ['body', 'query', 'params']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (!result.success) {
      const fields = {};
      for (const issue of result.error.issues) {
        const key = issue.path.join('.') || part;
        if (!fields[key]) fields[key] = issue.message;
      }
      return next(new AppError(422, 'VALIDATION_FAILED', 'Please check the highlighted fields.', { fields }));
    }
    req.valid[part] = result.data;
  }
  return next();
};

const limiter = (windowMinutes, max, message) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.isTest,
    handler: (_req, _res, next) => next(new AppError(429, 'RATE_LIMITED', message)),
  });

const limits = {
  api: limiter(1, 300, 'Too many requests. Please slow down.'),
  auth: limiter(15, 30, 'Too many attempts. Please try again in a few minutes.'),
  otp: limiter(15, 10, 'Too many code requests. Please try again later.'),
  register: limiter(60, 5, 'Too many registrations from this network. Please try again later.'),
  upload: limiter(60, 40, 'Too many uploads. Please try again later.'),
};

function notFound(_req, _res, next) {
  next(new AppError(404, 'NOT_FOUND', 'Not found.'));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) } });
  }
  if (err?.code === 11000) {
    return res.status(409).json({ error: { code: 'DUPLICATE', message: 'This record already exists.' } });
  }
  if (err?.name === 'MulterError') {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'Photo must be 5 MB or smaller.' : 'Invalid upload.';
    return res.status(400).json({ error: { code: 'UPLOAD_INVALID', message } });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'BAD_JSON', message: 'Malformed JSON body.' } });
  }
  if (err?.name === 'CastError') {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found.' } });
  }
  // Never echo internals (or request bodies, which may hold PII) to clients or logs.
  console.error('[error]', err?.name, err?.message, env.isProd ? '' : err?.stack);
  return res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Something went wrong. Please try again.' } });
}

module.exports = { requireAuth, requireActive, requirePublishedProfile, validate, limits, notFound, errorHandler };
