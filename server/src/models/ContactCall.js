const { Schema, model } = require('mongoose');

// A connected member tapped "Call" on another member's number. For admin activity reports; we never see call content.
const contactCallSchema = new Schema(
  {
    from: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    to: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
contactCallSchema.index({ createdAt: -1 });

module.exports = model('ContactCall', contactCallSchema);
