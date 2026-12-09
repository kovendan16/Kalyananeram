const express = require('express');
const multer = require('multer');
const env = require('../config/env');
const O = require('../constants/options');
const V = require('../validators');
const { requireAuth, requireActive, requirePublishedProfile, validate, limits } = require('../middleware');
const { AppError } = require('../utils');
const auth = require('../controllers/auth.controller');
const profile = require('../controllers/profile.controller');
const photo = require('../controllers/photo.controller');
const discovery = require('../controllers/discovery.controller');
const reports = require('../controllers/report.controller');
const shortlist = require('../controllers/shortlist.controller');
const interests = require('../controllers/interest.controller');
const notifications = require('../controllers/notification.controller');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: env.media.maxPhotoBytes, files: 1 } });

/** Cookie-authenticated endpoints require a custom header; cross-site forms cannot set it (CSRF defence). */
const requireClientHeader = (req, _res, next) =>
  req.get('x-kn-client') ? next() : next(new AppError(400, 'CLIENT_HEADER_MISSING', 'Missing client header.'));

const member = [requireAuth, requireActive];
const browsing = [...member, requirePublishedProfile];

// ---- Meta ----
router.get('/health', (_req, res) => res.json({ ok: true }));
router.get('/meta/options', (_req, res) => res.json(O));
router.get('/public/showcase', profile.publicShowcase);

// ---- Auth ----
router.post('/auth/register', limits.register, validate({ body: V.auth.register }), auth.register);
router.post('/auth/verify-otp', limits.auth, validate({ body: V.auth.verifyOtp }), auth.verifyOtp);
router.post('/auth/resend-otp', limits.otp, validate({ body: V.auth.resendOtp }), auth.resendOtp);
router.post('/auth/login', limits.auth, validate({ body: V.auth.login }), auth.login);
router.post('/auth/login/otp/request', limits.otp, validate({ body: V.auth.otpLoginRequest }), auth.requestLoginOtp);
router.post('/auth/login/otp/verify', limits.auth, validate({ body: V.auth.otpLoginVerify }), auth.verifyLoginOtp);
router.post('/auth/refresh', requireClientHeader, auth.refresh);
router.post('/auth/logout', requireClientHeader, auth.logout);
router.post('/auth/logout-all', requireAuth, auth.logoutAll);
router.post('/auth/forgot-password', limits.otp, validate({ body: V.auth.forgot }), auth.forgotPassword);
router.post('/auth/reset-password', limits.auth, validate({ body: V.auth.reset }), auth.resetPassword);
router.get('/auth/me', requireAuth, auth.me);

// ---- Account ----
router.post('/account/verify/send', requireAuth, limits.otp, validate({ body: V.auth.sendVerifyCode }), auth.sendVerifyCode);
router.post('/account/verify/confirm', requireAuth, limits.auth, validate({ body: V.auth.confirmVerifyCode }), auth.confirmVerifyCode);
router.post('/account/contact/change', requireAuth, limits.otp, validate({ body: V.auth.changeContact }), auth.changeContact);
router.post('/account/contact/confirm', requireAuth, limits.auth, validate({ body: V.auth.confirmContact }), auth.confirmContact);
router.post('/account/contact/remove-email', requireAuth, validate({ body: V.auth.confirmPassword }), auth.removeEmail);
router.patch('/account/alerts', requireAuth, validate({ body: V.auth.alerts }), auth.updateAlerts);
router.post('/account/change-password', ...member, validate({ body: V.auth.changePassword }), auth.changePassword);
router.post('/account/deactivate', ...member, validate({ body: V.auth.confirmPassword }), auth.deactivate);
router.post('/account/delete', requireAuth, validate({ body: V.auth.confirmPassword }), auth.deleteAccount);

// ---- My profile (wizard) ----
router.get('/profile/me', ...member, profile.getMine);
router.put('/profile/me/personal', ...member, validate({ body: V.profile.personal }), profile.updatePersonal);
router.put('/profile/me/family', ...member, validate({ body: V.profile.family }), profile.updateFamily);
router.put('/profile/me/preferences', ...member, validate({ body: V.profile.preferences }), profile.updatePreferences);
router.patch('/profile/me/visibility', ...member, validate({ body: V.profile.visibility }), profile.updateVisibility);
router.post('/profile/me/verification-request', ...member, validate({ body: V.profile.verificationRequest }), profile.requestVerification);
router.put('/profile/me/horoscope', ...member, validate({ body: V.profile.horoscope }), profile.updateHoroscope);
router.post('/profile/me/horoscope/document', ...member, limits.upload, upload.single('document'), profile.uploadHoroscopeDocument);
router.delete('/profile/me/horoscope/document', ...member, profile.deleteHoroscopeDocument);
router.get('/horoscope-doc/:id', validate({ params: V.objectIdParam }), profile.serveHoroscopeDocument);

// ---- Photos ----
router.get('/photos', ...member, photo.list);
router.post('/photos', ...member, limits.upload, upload.single('photo'), validate({ body: V.photo.upload }), photo.upload);
router.post('/photos/reorder', ...member, validate({ body: V.photo.reorder }), photo.reorder);
router.patch('/photos/:id', ...member, validate({ params: V.photo.idParam, body: V.photo.update }), photo.update);
router.put('/photos/:id/file', ...member, limits.upload, upload.single('photo'), validate({ params: V.photo.idParam }), photo.replace);
router.delete('/photos/:id', ...member, validate({ params: V.photo.idParam }), photo.remove);
router.get('/media/:id', validate({ params: V.objectIdParam }), photo.serveLocal);

// ---- Discovery ----
router.get('/discovery/search', ...browsing, validate({ query: V.discovery.search }), discovery.search);
router.get('/discovery/recommended', ...browsing, discovery.recommended);
router.get('/discovery/recently-joined', ...browsing, discovery.recentlyJoined);
router.get('/discovery/recently-active', ...browsing, discovery.recentlyActive);
router.get('/discovery/stats', ...browsing, discovery.stats);
router.get('/showcase/:key', ...browsing, profile.resolveShowcase);
router.get('/profiles/:code', ...browsing, validate({ params: V.profile.codeParam }), profile.getByCode);
router.get('/profiles/:code/similar', ...browsing, validate({ params: V.profile.codeParam }), discovery.similar);

// ---- Interests (connection requests) ----
router.get('/interests', ...browsing, validate({ query: V.interest.list }), interests.list);
router.get('/interests/counts', ...browsing, interests.counts);
router.post('/interests/to/:code', ...browsing, validate({ params: V.profile.codeParam, body: V.interest.send }), interests.send);
router.post('/interests/:id/respond', ...browsing, validate({ params: V.objectIdParam, body: V.interest.respond }), interests.respond);
router.post('/contacts/:code/call', ...browsing, validate({ params: V.profile.codeParam }), interests.logCall);
router.post('/interests/:id/remove', ...browsing, validate({ params: V.objectIdParam }), interests.removeConnection);
router.post('/interests/:id/withdraw', ...browsing, validate({ params: V.objectIdParam }), interests.withdraw);

// ---- Saved profiles ----
router.get('/shortlist', ...browsing, shortlist.list);
router.get('/shortlist/me', ...browsing, shortlist.savedMe);
router.get('/notifications', ...browsing, notifications.list);
router.post('/notifications/stream-ticket', ...browsing, notifications.streamTicket);
router.get('/notifications/stream', notifications.stream);
router.get('/notifications/summary', ...browsing, notifications.summary);
router.get('/notifications/push/key', requireAuth, notifications.pushKey);
router.post('/notifications/push/subscribe', requireAuth, validate({ body: V.notification.pushSubscribe }), notifications.pushSubscribe);
router.post('/notifications/push/unsubscribe', requireAuth, validate({ body: V.notification.pushUnsubscribe }), notifications.pushUnsubscribe);
router.post('/notifications/read', ...browsing, validate({ body: V.notification.read }), notifications.markRead);
router.put('/shortlist/:code', ...browsing, validate({ params: V.profile.codeParam }), shortlist.save);
router.delete('/shortlist/:code', ...browsing, validate({ params: V.profile.codeParam }), shortlist.unsave);

// ---- Reports (member side) ----
const evidenceUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: env.media.maxPhotoBytes, files: 3 } });
router.post('/reports', ...member, limits.upload, evidenceUpload.array('evidence', 3), validate({ body: V.report.create }), reports.create);
router.get('/reports/mine', ...member, reports.mine);
router.get('/evidence/:id', validate({ params: V.objectIdParam }), reports.serveEvidence);

// ---- Admin console ----
router.use('/admin', require('./admin'));

module.exports = router;
