const { Schema, model } = require('mongoose');
const crypto = require('crypto');

const REPORT_CATEGORIES = [
  'fake_profile',
  'impersonation',
  'incorrect_identity',
  'stolen_photos',
  'inappropriate_photos',
  'harassment',
  'fraud_scam',
  'suspicious_behaviour',
  'underage',
  'spam',
  'other',
];
const REPORT_STATUSES = ['submitted', 'under_review', 'action_taken', 'rejected', 'closed'];
const OPEN_STATUSES = ['submitted', 'under_review'];
const REPORT_CONTEXTS = ['profile', 'photo', 'message'];

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newReportId = () => `RPT-${Array.from(crypto.randomBytes(7), (b) => ALPHABET[b % ALPHABET.length]).join('')}`;

const reportSchema = new Schema(
  {
    reportId: { type: String, unique: true, default: newReportId }, // shown to the reporter
    reporter: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reported: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reportedProfileCode: String, // captured at submission time (profile may later be deleted)
    category: { type: String, enum: REPORT_CATEGORIES, required: true },
    context: { type: String, enum: REPORT_CONTEXTS, default: 'profile' },
    photo: { type: Schema.Types.ObjectId, ref: 'ProfilePhoto' }, // when context = photo
    description: { type: String, trim: true, maxlength: 2000 },
    evidence: [{ type: Schema.Types.ObjectId, ref: 'ReportEvidence' }],
    status: { type: String, enum: REPORT_STATUSES, default: 'submitted', index: true },
    // Internal only - never returned to the reporter.
    notes: [
      {
        admin: { type: Schema.Types.ObjectId, ref: 'Admin' },
        adminName: String,
        note: { type: String, maxlength: 2000 },
        at: { type: Date, default: Date.now },
      },
    ],
    resolution: { type: String, maxlength: 1000 }, // short outcome text shown to the reporter
    resolvedBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
    resolvedAt: Date,
  },
  { timestamps: true }
);

reportSchema.index({ reporter: 1, reported: 1, category: 1, status: 1 });
reportSchema.index({ status: 1, createdAt: -1 });

module.exports = model('UserReport', reportSchema);
Object.assign(module.exports, { REPORT_CATEGORIES, REPORT_STATUSES, OPEN_STATUSES, REPORT_CONTEXTS });
