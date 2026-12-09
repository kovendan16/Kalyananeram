const { Schema, model } = require('mongoose');
const { PHOTO_VISIBILITY } = require('../constants/options');

const photoSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    storage: {
      driver: { type: String, enum: ['local', 'cloudinary', 's3'], required: true },
      key: { type: String, required: true }, // object key / public_id - never exposed directly
    },
    width: Number,
    height: Number,
    bytes: Number,
    contentHash: { type: String, index: true }, // sha256 of processed bytes, used for duplicate detection
    isPrimary: { type: Boolean, default: false },
    // members: any logged-in member with a published profile; connections: accepted interests only (Phase 3)
    visibility: { type: String, enum: PHOTO_VISIBILITY, default: 'members' },
    order: { type: Number, default: 0 },
    moderationStatus: { type: String, enum: ['active', 'hidden_by_admin'], default: 'active' },
  },
  { timestamps: true }
);

module.exports = model('ProfilePhoto', photoSchema);
