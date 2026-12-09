const { Schema, model } = require('mongoose');

const MODERATION_ACTIONS = ['warn', 'restrict', 'suspend', 'ban', 'restore', 'delete'];

// Per-member moderation history, shown on the member's admin page.
const moderationSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    admin: { type: Schema.Types.ObjectId, ref: 'Admin', required: true },
    action: { type: String, enum: MODERATION_ACTIONS, required: true },
    reason: { type: String, required: true, maxlength: 1000 },
    previousStatus: String,
    newStatus: String,
    until: Date,
    report: { type: Schema.Types.ObjectId }, // Phase 4: linked UserReport
  },
  { timestamps: true }
);

module.exports = model('ModerationAction', moderationSchema);
module.exports.MODERATION_ACTIONS = MODERATION_ACTIONS;
