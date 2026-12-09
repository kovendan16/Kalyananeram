const { Schema, model } = require('mongoose');

const INTEREST_STATUSES = ['pending', 'accepted', 'declined', 'withdrawn', 'removed']; // removed = a connection ended by either member

// A connection request ("Send Interest"). Accepted = connected: both members can see each other's
// mobile number (Call button) and their "connections only" photos and horoscope.
const interestSchema = new Schema(
  {
    from: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    to: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: INTEREST_STATUSES, default: 'pending', index: true },
    message: { type: String, trim: true, maxlength: 300 },
    respondedAt: Date,
    removedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    removedAt: Date,
  },
  { timestamps: true }
);

interestSchema.index({ from: 1, to: 1 }, { unique: true }); // one request per direction; re-sends reuse it
interestSchema.index({ to: 1, status: 1, createdAt: -1 });
interestSchema.index({ from: 1, status: 1, createdAt: -1 });

module.exports = model('Interest', interestSchema);
module.exports.INTEREST_STATUSES = INTEREST_STATUSES;
