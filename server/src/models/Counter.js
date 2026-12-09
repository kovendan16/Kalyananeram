const { Schema, model } = require('mongoose');

// Atomic sequence numbers (e.g. profile IDs KN001, KN002 …). One document per sequence name.
const counterSchema = new Schema({ _id: { type: String, required: true }, seq: { type: Number, default: 0 } }, { versionKey: false });
const Counter = model('Counter', counterSchema);

/** Returns the next number in a sequence. Safe under concurrent requests ($inc is atomic). */
async function nextSequence(name) {
  const doc = await Counter.findOneAndUpdate({ _id: name }, { $inc: { seq: 1 } }, { upsert: true, new: true });
  return doc.seq;
}

/** KN + number, zero-padded to at least 3 digits: KN001 … KN999, KN1000 … */
const formatProfileCode = (n) => `KN${String(n).padStart(3, '0')}`;

module.exports = Counter;
module.exports.nextSequence = nextSequence;
module.exports.formatProfileCode = formatProfileCode;
