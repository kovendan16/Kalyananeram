const { Schema, model } = require('mongoose');

// Screenshots attached to a report. Stored privately; signed URLs are minted only for admins with
// reports:manage. Re-encoded on upload (metadata stripped) like profile photos.
const evidenceSchema = new Schema(
  {
    uploader: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    report: { type: Schema.Types.ObjectId, ref: 'UserReport', index: true },
    storage: {
      driver: { type: String, enum: ['local', 'cloudinary', 's3'], required: true },
      key: { type: String, required: true },
    },
    width: Number,
    height: Number,
    bytes: Number,
  },
  { timestamps: true }
);

module.exports = model('ReportEvidence', evidenceSchema);
