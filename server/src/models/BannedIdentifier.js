const { Schema, model } = require('mongoose');

/**
 * Remembers the email / mobile of BANNED accounts so the same person can't simply register again.
 * Only a keyed one-way hash is stored (never the raw email or number), so the list survives even if the
 * banned account's personal data is later deleted. Lifting the ban removes the entries.
 */
const bannedSchema = new Schema(
  {
    kind: { type: String, enum: ['email', 'mobile'], required: true },
    hash: { type: String, required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reason: { type: String, maxlength: 1000 },
    bannedBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
    bannedAt: { type: Date, default: Date.now },
    attempts: [{ at: { type: Date, default: Date.now }, via: { type: String, enum: ['register', 'admin_create'] } }],
  },
  { timestamps: true }
);

bannedSchema.index({ kind: 1, hash: 1 }, { unique: true });

module.exports = model('BannedIdentifier', bannedSchema);
