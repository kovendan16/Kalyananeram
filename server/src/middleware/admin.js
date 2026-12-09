const { Admin, AuditLog } = require('../models');
const { verifyAccessToken } = require('../services/token.service');
const { can } = require('../constants/permissions');
const { AppError } = require('../utils');

/** Verifies an admin access token (member tokens are rejected by type) and loads req.admin. */
async function requireAdmin(req, _res, next) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(new AppError(401, 'AUTH_REQUIRED', 'Please log in.'));
  let payload;
  try {
    payload = verifyAccessToken(token, 'admin');
  } catch {
    return next(new AppError(401, 'TOKEN_INVALID', 'Your session has expired.'));
  }
  const admin = await Admin.findById(payload.sub);
  if (!admin || admin.status !== 'active') return next(new AppError(401, 'TOKEN_INVALID', 'Your session has expired.'));
  if (admin.passwordChangedAt && payload.iat * 1000 < admin.passwordChangedAt.getTime() - 1000) {
    return next(new AppError(401, 'TOKEN_INVALID', 'Your session has expired.'));
  }
  req.admin = admin;
  return next();
}

/** Route-level permission check. Every admin route declares exactly what it needs. */
const requirePermission = (...permissions) => (req, _res, next) => {
  if (!permissions.every((p) => can(req.admin.role, p))) {
    return next(new AppError(403, 'FORBIDDEN', "Your role doesn't allow this action."));
  }
  return next();
};

/** Writes an audit entry for the current admin. */
function audit(req, { action, targetType, targetId, targetLabel, reason, metadata }) {
  return AuditLog.create({
    actor: req.admin._id,
    actorEmail: req.admin.email,
    actorRole: req.admin.role,
    action,
    targetType,
    targetId,
    targetLabel,
    reason,
    metadata,
    ip: req.ip,
    userAgent: (req.get('user-agent') || '').slice(0, 300),
  });
}

module.exports = { requireAdmin, requirePermission, audit };
