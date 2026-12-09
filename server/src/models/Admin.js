const { Schema, model } = require('mongoose');
const { ROLE_KEYS, ROLES } = require('../constants/permissions');

// Admins live in their own collection: a member account can never be promoted into the console.
const adminSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLE_KEYS, required: true },
    status: { type: String, enum: ['active', 'disabled'], default: 'active' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
    lastLoginAt: Date,
    passwordChangedAt: Date,
    failedLoginCount: { type: Number, default: 0 },
    lockUntil: Date,
  },
  { timestamps: true }
);

adminSchema.methods.toSafe = function toSafe() {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    role: this.role,
    roleLabel: ROLES[this.role]?.label,
    permissions: ROLES[this.role]?.permissions || [],
    status: this.status,
    lastLoginAt: this.lastLoginAt,
    createdAt: this.createdAt,
  };
};

module.exports = model('Admin', adminSchema);
