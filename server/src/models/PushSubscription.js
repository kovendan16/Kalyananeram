const { Schema, model } = require('mongoose');

/** A browser/device that agreed to receive push notifications for a member. */
const pushSubscriptionSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    endpoint: { type: String, required: true, unique: true }, // push-service URL (unique per browser)
    keys: { p256dh: { type: String, required: true }, auth: { type: String, required: true } },
    userAgent: { type: String, maxlength: 300 },
    lastSentAt: Date,
  },
  { timestamps: true }
);

module.exports = model('PushSubscription', pushSubscriptionSchema);
