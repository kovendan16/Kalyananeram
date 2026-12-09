const { Schema, model } = require('mongoose');

// One row per issued refresh token. Tokens rotate on every refresh; reuse of a rotated
// token revokes the whole family (likely theft).
const sessionSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, required: true, index: true }, // User or Admin id, per `kind`
    kind: { type: String, enum: ['user', 'admin'], default: 'user' },
    tokenHash: { type: String, required: true, unique: true },
    family: { type: String, required: true, index: true },
    expiresAt: { type: Date, required: true },
    revokedAt: Date,
    revokedReason: String,
    rotatedAt: Date,
    userAgent: { type: String, maxlength: 300 },
    ip: String,
  },
  { timestamps: true }
);

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = model('Session', sessionSchema);
