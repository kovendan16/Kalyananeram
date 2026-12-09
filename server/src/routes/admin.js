const express = require('express');
const V = require('../validators');
const { validate, limits } = require('../middleware');
const { requireAdmin, requirePermission } = require('../middleware/admin');
const { PERMISSIONS: P } = require('../constants/permissions');
const { AppError } = require('../utils');
const c = require('../controllers/admin.controller');
const r = require('../controllers/report.controller');

const router = express.Router();
const clientHeader = (req, _res, next) => (req.get('x-kn-client') ? next() : next(new AppError(400, 'CLIENT_HEADER_MISSING', 'Missing client header.')));
const id = validate({ params: V.objectIdParam });

// Auth
router.post('/auth/login', limits.auth, validate({ body: V.admin.login }), c.login);
router.post('/auth/refresh', clientHeader, c.refresh);
router.post('/auth/logout', clientHeader, c.logout);
router.get('/auth/me', requireAdmin, c.me);
router.post('/auth/change-password', requireAdmin, validate({ body: V.admin.changePassword }), c.changePassword);

// Everything below needs an admin session plus a specific permission.
router.use(requireAdmin);

router.get('/stats', requirePermission(P.DASHBOARD_VIEW), c.stats);

router.get('/users', requirePermission(P.USERS_VIEW), validate({ query: V.admin.listUsers }), c.listUsers);
router.get('/users/:id', requirePermission(P.USERS_VIEW), id, c.getUser);
router.post('/users', requirePermission(P.USERS_CREATE), validate({ body: V.admin.createMember }), c.createMember);
router.get('/banned', requirePermission(P.USERS_VIEW), c.listBanned);
router.post('/users/:id/moderate', requirePermission(P.USERS_MODERATE), id, validate({ body: V.admin.moderate }), c.moderateUser);
router.post('/users/:id/delete', requirePermission(P.USERS_DELETE), id, validate({ body: V.admin.deleteUser }), c.deleteUser);
router.post('/users/:id/verification', requirePermission(P.VERIFICATIONS_REVIEW), id, validate({ body: V.admin.verify }), c.setVerification);
router.patch('/users/:id', requirePermission(P.USERS_EDIT), id, validate({ body: V.admin.editUser }), c.editUser);
router.post('/users/:id/reset-password', requirePermission(P.USERS_RESET_PASSWORD), id, validate({ body: V.admin.resetUserPassword }), c.resetUserPassword);

router.get('/admins', requirePermission(P.ADMINS_MANAGE), c.listAdmins);
router.post('/admins', requirePermission(P.ADMINS_MANAGE), validate({ body: V.admin.createAdmin }), c.createAdmin);
router.patch('/admins/:id', requirePermission(P.ADMINS_MANAGE), id, validate({ body: V.admin.updateAdmin }), c.updateAdmin);

router.get('/reports', requirePermission(P.REPORTS_MANAGE), validate({ query: V.report.adminList }), r.adminList);
router.get('/reports/:id', requirePermission(P.REPORTS_MANAGE), id, r.adminGet);
router.post('/reports/:id/status', requirePermission(P.REPORTS_MANAGE), id, validate({ body: V.report.adminStatus }), r.adminSetStatus);
router.post('/reports/:id/notes', requirePermission(P.REPORTS_MANAGE), id, validate({ body: V.report.adminNote }), r.adminAddNote);
router.post('/photos/:id/visibility', requirePermission(P.REPORTS_MANAGE), id, validate({ body: V.report.hidePhoto }), r.adminHidePhoto);

router.get('/audit-logs', requirePermission(P.AUDIT_VIEW), validate({ query: V.admin.listAudit }), c.listAudit);

module.exports = router;
