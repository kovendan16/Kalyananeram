const { Schema, model } = require('mongoose');

// "Saved profiles": `user` saved `saved`. Also drives the "Saved profiles only" photo visibility:
// a member's restricted photos become visible to the people that member has saved.
const shortlistSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    saved: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

shortlistSchema.index({ user: 1, saved: 1 }, { unique: true });
shortlistSchema.index({ user: 1, createdAt: -1 });

module.exports = model('Shortlist', shortlistSchema);
