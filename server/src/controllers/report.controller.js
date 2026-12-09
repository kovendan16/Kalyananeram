const fs = require('fs');
const { UserReport, ReportEvidence, MatrimonialProfile, ProfilePhoto, User, ModerationAction } = require('../models');
const { OPEN_STATUSES } = require('../models/UserReport');
const { getDriver, localDriver } = require('../services/storage');
const { serializePhoto, refreshCompletion } = require('../services/profile.service');
const { processImage } = require('./photo.controller');
const { audit } = require('../middleware/admin');
const { AppError, ageFromDob } = require('../utils');

const DAILY_REPORT_LIMIT = 10;
const REPEAT_FLAG_THRESHOLD = 3; // distinct reporters with open reports -> flagged for priority human review

// ---------------- Member side ----------------

exports.create = async (req, res) => {
  const { profileCode, category, context, photoId, description } = req.valid.body;
  const profile = await MatrimonialProfile.findOne({ profileCode });
  if (!profile) throw new AppError(404, 'NOT_FOUND', 'Profile not found.');
  if (String(profile.user) === String(req.user._id)) throw new AppError(400, 'SELF_REPORT', "You can't report your own profile.");

  if (photoId) {
    const owned = await ProfilePhoto.exists({ _id: photoId, user: profile.user });
    if (!owned) throw new AppError(404, 'NOT_FOUND', 'Photo not found.');
  }

  // Prevent accidental duplicates: one open report per reporter + member + reason.
  const existing = await UserReport.findOne({ reporter: req.user._id, reported: profile.user, category, status: { $in: OPEN_STATUSES } });
  if (existing) {
    throw new AppError(409, 'REPORT_EXISTS', `You already reported this for this member (${existing.reportId}). Our team is reviewing it.`, {
      reportId: existing.reportId,
    });
  }
  const recent = await UserReport.countDocuments({ reporter: req.user._id, createdAt: { $gte: new Date(Date.now() - 86400000) } });
  if (recent >= DAILY_REPORT_LIMIT) throw new AppError(429, 'REPORT_LIMIT', 'You have submitted many reports today. Please try again tomorrow.');

  const files = req.files || [];
  const processed = [];
  for (const file of files) processed.push(await processImage(file, { minSize: 100 }));

  const report = new UserReport({
    reporter: req.user._id,
    reported: profile.user,
    reportedProfileCode: profile.profileCode,
    category,
    context: photoId ? 'photo' : context,
    photo: photoId || undefined,
    description,
  });
  const driver = getDriver();
  for (const img of processed) {
    const { key } = await driver.save(img.data, { folder: 'evidence' });
    const ev = await ReportEvidence.create({ uploader: req.user._id, report: report._id, storage: { driver: driver.name, key }, width: img.width, height: img.height, bytes: img.bytes });
    report.evidence.push(ev._id);
  }
  await report.save();

  res.status(201).json({ report: { reportId: report.reportId, status: report.status, category: report.category, createdAt: report.createdAt } });
};

exports.mine = async (req, res) => {
  const reports = await UserReport.find({ reporter: req.user._id }).sort({ createdAt: -1 }).limit(100).lean();
  const profiles = await MatrimonialProfile.find({ user: { $in: reports.map((r) => r.reported) } }).select('user displayName').lean();
  const names = new Map(profiles.map((p) => [String(p.user), p.displayName]));
  res.json({
    items: reports.map((r) => ({
      reportId: r.reportId,
      category: r.category,
      context: r.context,
      status: r.status,
      resolution: r.resolution || null,
      reportedName: names.get(String(r.reported)) || 'Removed member',
      reportedProfileCode: r.reportedProfileCode,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    })),
  });
};

// ---------------- Admin side ----------------

async function reporterCounts(userIds) {
  const rows = await UserReport.aggregate([
    { $match: { reported: { $in: userIds }, status: { $in: OPEN_STATUSES } } },
    { $group: { _id: '$reported', reporters: { $addToSet: '$reporter' }, open: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), { distinctReporters: r.reporters.length, open: r.open }]));
}

exports.adminList = async (req, res) => {
  const { status, category, open, page, limit } = req.valid.query;
  const filter = {};
  if (status) filter.status = status;
  else if (open) filter.status = { $in: OPEN_STATUSES };
  if (category) filter.category = category;

  const [items, total] = await Promise.all([
    UserReport.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    UserReport.countDocuments(filter),
  ]);
  const userIds = [...new Set(items.flatMap((r) => [String(r.reported), String(r.reporter)]))];
  const [users, counts] = await Promise.all([
    User.find({ _id: { $in: userIds } }).select('fullName status').lean(),
    reporterCounts(items.map((r) => r.reported)),
  ]);
  const u = new Map(users.map((x) => [String(x._id), x]));
  res.json({
    items: items.map((r) => {
      const c = counts.get(String(r.reported)) || { distinctReporters: 0, open: 0 };
      return {
        id: r._id,
        reportId: r.reportId,
        category: r.category,
        context: r.context,
        status: r.status,
        evidenceCount: r.evidence?.length || 0,
        reported: { id: r.reported, name: u.get(String(r.reported))?.fullName, status: u.get(String(r.reported))?.status, profileCode: r.reportedProfileCode },
        reporter: { id: r.reporter, name: u.get(String(r.reporter))?.fullName },
        openReportsAgainst: c.open,
        flagged: c.distinctReporters >= REPEAT_FLAG_THRESHOLD, // for human review only; never automatic action
        createdAt: r.createdAt,
      };
    }),
    total,
    page,
    limit,
    hasMore: page * limit < total,
  });
};

async function loadReport(id) {
  const report = await UserReport.findById(id);
  if (!report) throw new AppError(404, 'NOT_FOUND', 'Report not found.');
  return report;
}

exports.adminGet = async (req, res) => {
  const report = await loadReport(req.valid.params.id);
  const [reported, reporter, profile, evidence, photo, others, counts, history] = await Promise.all([
    User.findById(report.reported),
    User.findById(report.reporter).select('fullName status createdAt'),
    MatrimonialProfile.findOne({ user: report.reported }),
    ReportEvidence.find({ _id: { $in: report.evidence } }),
    report.photo ? ProfilePhoto.findById(report.photo) : null,
    UserReport.find({ reported: report.reported, _id: { $ne: report._id } }).sort({ createdAt: -1 }).limit(20).lean(),
    reporterCounts([report.reported]),
    ModerationAction.find({ user: report.reported }).sort({ createdAt: -1 }).limit(10).populate('admin', 'name').lean(),
  ]);
  await audit(req, { action: 'report.view', targetType: 'report', targetId: report._id, targetLabel: report.reportId });
  const adminRel = { isOwner: true, isConnected: true };
  const c = counts.get(String(report.reported)) || { distinctReporters: 0, open: 0 };

  res.json({
    report: {
      id: report._id,
      reportId: report.reportId,
      category: report.category,
      context: report.context,
      description: report.description,
      status: report.status,
      resolution: report.resolution,
      resolvedAt: report.resolvedAt,
      notes: report.notes,
      createdAt: report.createdAt,
      evidence: evidence.map((e) => ({ id: e._id, url: getDriver(e.storage.driver).signedUrl(e, 'evidence'), width: e.width, height: e.height })),
      photo: photo ? { ...serializePhoto(photo, adminRel), moderationStatus: photo.moderationStatus } : null,
    },
    reported: reported
      ? {
          id: reported._id,
          fullName: reported.fullName,
          status: reported.status,
          statusReason: reported.statusReason,
          age: ageFromDob(reported.dob),
          gender: reported.gender,
          joinedAt: reported.createdAt,
          profileCode: profile?.profileCode || report.reportedProfileCode,
          badges: profile?.badges,
        }
      : null,
    reporter: reporter ? { id: reporter._id, fullName: reporter.fullName, status: reporter.status, joinedAt: reporter.createdAt } : null,
    signals: { openReportsAgainst: c.open, distinctReporters: c.distinctReporters, flagged: c.distinctReporters >= REPEAT_FLAG_THRESHOLD },
    otherReports: others.map((o) => ({ id: o._id, reportId: o.reportId, category: o.category, status: o.status, createdAt: o.createdAt })),
    moderationHistory: history.map((h) => ({ action: h.action, reason: h.reason, admin: h.admin?.name, createdAt: h.createdAt })),
  });
};

const TERMINAL = ['action_taken', 'rejected', 'closed'];

exports.adminSetStatus = async (req, res) => {
  const { status, note, resolution } = req.valid.body;
  const report = await loadReport(req.valid.params.id);
  const before = report.status;
  if (before === status) throw new AppError(409, 'NO_CHANGE', `Report is already ${status.replace('_', ' ')}.`);
  report.status = status;
  if (TERMINAL.includes(status)) {
    report.resolvedBy = req.admin._id;
    report.resolvedAt = new Date();
    if (resolution) report.resolution = resolution;
  } else {
    report.resolvedBy = undefined;
    report.resolvedAt = undefined;
  }
  if (note) report.notes.push({ admin: req.admin._id, adminName: req.admin.name, note });
  await report.save();
  await audit(req, { action: 'report.status', targetType: 'report', targetId: report._id, targetLabel: report.reportId, reason: note, metadata: { before, after: status } });
  res.json({ status: report.status });
};

exports.adminAddNote = async (req, res) => {
  const report = await loadReport(req.valid.params.id);
  report.notes.push({ admin: req.admin._id, adminName: req.admin.name, note: req.valid.body.note });
  if (report.status === 'submitted') report.status = 'under_review';
  await report.save();
  await audit(req, { action: 'report.note', targetType: 'report', targetId: report._id, targetLabel: report.reportId, reason: req.valid.body.note });
  res.json({ notes: report.notes, status: report.status });
};

/** Hides a single photo (e.g. inappropriate / stolen) without touching the rest of the account. */
exports.adminHidePhoto = async (req, res) => {
  const photo = await ProfilePhoto.findById(req.valid.params.id);
  if (!photo) throw new AppError(404, 'NOT_FOUND', 'Photo not found.');
  photo.moderationStatus = req.valid.body.hidden ? 'hidden_by_admin' : 'active';
  await photo.save();
  const profile = await MatrimonialProfile.findOne({ user: photo.user });
  if (profile) await refreshCompletion(profile);
  await audit(req, {
    action: req.valid.body.hidden ? 'photo.hide' : 'photo.unhide',
    targetType: 'user',
    targetId: photo.user,
    targetLabel: profile?.profileCode,
    reason: req.valid.body.reason,
    metadata: { photoId: String(photo._id) },
  });
  res.json({ moderationStatus: photo.moderationStatus });
};

/** Streams a locally stored evidence screenshot (admin-minted signed URL). */
exports.serveEvidence = async (req, res) => {
  const { id } = req.valid.params;
  if (!localDriver.verifySignature(id, req.query.exp, req.query.sig, 'evidence')) throw new AppError(403, 'MEDIA_FORBIDDEN', 'This link has expired.');
  const ev = await ReportEvidence.findById(id);
  if (!ev || ev.storage.driver !== 'local') throw new AppError(404, 'NOT_FOUND', 'Not found.');
  const file = localDriver.filePath(ev.storage.key);
  if (!fs.existsSync(file)) throw new AppError(404, 'NOT_FOUND', 'Not found.');
  res.set({ 'Content-Type': 'image/webp', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  fs.createReadStream(file).pipe(res);
};

/** Links a moderation action to a report and marks the report resolved. Called from the moderation endpoint. */
exports.linkModeration = async (req, reportId, user, action) => {
  const report = await UserReport.findById(reportId);
  if (!report || String(report.reported) !== String(user._id)) throw new AppError(404, 'NOT_FOUND', 'Report not found for this member.');
  if (action !== 'restore' && !TERMINAL.includes(report.status)) {
    report.status = 'action_taken';
    report.resolvedBy = req.admin._id;
    report.resolvedAt = new Date();
    report.resolution = report.resolution || 'We reviewed your report and took action on this account.';
    await report.save();
  }
  return report;
};
