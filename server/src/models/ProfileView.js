const { Schema, model } = require('mongoose');

// One document per (viewer, viewed) pair; updated on each visit.
const viewSchema = new Schema(
  {
    viewer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    viewed: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    count: { type: Number, default: 1 },
    lastViewedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

viewSchema.index({ viewer: 1, viewed: 1 }, { unique: true });
viewSchema.index({ viewed: 1, lastViewedAt: -1 });

module.exports = model('ProfileView', viewSchema);
