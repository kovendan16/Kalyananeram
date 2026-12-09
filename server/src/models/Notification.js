const { Schema, model } = require('mongoose');

const NOTIFICATION_TYPES = ['shortlisted', 'interest_received', 'interest_accepted'];

// In-app notifications. One row per (recipient, actor, type): repeating an action refreshes it instead of piling up.
const notificationSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true }, // recipient
  actor: { type: Schema.Types.ObjectId, ref: 'User', required: true }, // who did it
  type: { type: String, enum: NOTIFICATION_TYPES, required: true },
  readAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
});

notificationSchema.index({ user: 1, actor: 1, type: 1 }, { unique: true });
notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 3600 }); // kept for 90 days

module.exports = model('Notification', notificationSchema);
module.exports.NOTIFICATION_TYPES = NOTIFICATION_TYPES;
