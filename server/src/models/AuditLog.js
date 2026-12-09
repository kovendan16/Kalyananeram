const { Schema, model } = require('mongoose');

/**
 * Append-only record of every admin action (who, what, to whom, when, why).
 * Updates and deletes are blocked at the model layer.
 * Never store raw identity documents, OTPs, passwords or tokens in `metadata`.
 */
const auditSchema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, ref: 'Admin', required: true, index: true },
    actorEmail: String,
    actorRole: String,
    action: { type: String, required: true, index: true }, // e.g. user.suspend, admin.create, user.view
    targetType: { type: String, enum: ['user', 'admin', 'report', 'verification', 'system'], required: true },
    targetId: { type: Schema.Types.ObjectId, index: true },
    targetLabel: String, // human-readable (profile code / admin email) captured at the time
    reason: { type: String, maxlength: 1000 },
    metadata: { type: Schema.Types.Mixed },
    ip: String,
    userAgent: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditSchema.index({ createdAt: -1 });

const immutable = function blockMutation(next) {
  next(new Error('Audit logs are append-only'));
};
for (const op of ['updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne', 'deleteOne', 'deleteMany', 'findOneAndDelete']) {
  auditSchema.pre(op, immutable);
}
auditSchema.pre('save', function onlyInsert(next) {
  if (!this.isNew) return next(new Error('Audit logs are append-only'));
  return next();
});

module.exports = model('AuditLog', auditSchema);
