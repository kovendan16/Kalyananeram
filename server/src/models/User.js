const { Schema, model } = require('mongoose');
const { GENDERS, MARITAL_STATUSES, PROFILE_CREATED_BY } = require('../constants/options');

const USER_STATUSES = [
  'pending_verification', // registered, OTPs not yet confirmed
  'active',
  'deactivated', // user-initiated, reversible by logging in
  'restricted', // admin: limited actions (Phase 4)
  'suspended', // admin: temporary block (Phase 4)
  'banned', // admin: permanent (Phase 4)
  'deleted', // user-initiated deletion; PII scrubbed
];

const userSchema = new Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, unique: true, sparse: true, lowercase: true, trim: true }, // optional; mobile is the required identifier
    mobile: { type: String, required: true, unique: true }, // E.164
    passwordHash: { type: String, required: true, select: false },
    dob: { type: Date, required: true },
    gender: { type: String, enum: GENDERS, required: true },
    maritalStatus: { type: String, enum: MARITAL_STATUSES, required: true },
    religion: { type: String, trim: true, maxlength: 40 },
    community: { type: String, trim: true, maxlength: 60 },
    location: {
      city: { type: String, trim: true, maxlength: 60 },
      state: { type: String, trim: true, maxlength: 60 },
      country: { type: String, trim: true, maxlength: 60, default: 'India' },
    },
    profileCreatedBy: { type: String, enum: PROFILE_CREATED_BY, required: true },

    emailVerifiedAt: Date,
    mobileVerifiedAt: Date,
    status: { type: String, enum: USER_STATUSES, default: 'pending_verification', index: true },
    statusReason: { type: String, maxlength: 500 },
    statusUntil: Date, // for time-boxed suspensions

    // Off-app alerts. SMS costs money, so new-profile SMS is opt-in and every member has a daily cap.
    alerts: {
      smsInterests: { type: Boolean, default: true }, // new interest received / interest accepted
      smsNewProfiles: { type: Boolean, default: false },
      email: { type: Boolean, default: true }, // only sent to a verified email
      push: { type: Boolean, default: true }, // browser push (only to devices the member enabled)
      pushNewProfiles: { type: Boolean, default: false },
    },
    // Proof of consent (DPDP Act 2023): which Terms/Privacy version was accepted, and when.
    consent: { termsVersion: String, acceptedAt: Date },
    smsDay: String, // YYYY-MM-DD of smsCount
    smsCount: { type: Number, default: 0 },

    lastActiveAt: { type: Date, index: true },
    lastLoginAt: Date,
    passwordChangedAt: Date,
    mustChangePassword: { type: Boolean, default: false }, // set when an admin issues a temporary password
    createdByAdmin: { type: Schema.Types.ObjectId, ref: 'Admin' }, // account created by staff (assisted registration)
    failedLoginCount: { type: Number, default: 0 },
    lockUntil: Date,
    deactivatedAt: Date,
    deletedAt: Date,
  },
  { timestamps: true }
);

userSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.passwordHash;
    delete ret.__v;
    delete ret.failedLoginCount;
    delete ret.lockUntil;
    return ret;
  },
});

/** Shape returned to the account owner only. */
userSchema.methods.toSelf = function toSelf() {
  return {
    id: this._id,
    fullName: this.fullName,
    email: this.email,
    mobile: this.mobile,
    dob: this.dob,
    gender: this.gender,
    maritalStatus: this.maritalStatus,
    religion: this.religion,
    community: this.community,
    location: this.location,
    profileCreatedBy: this.profileCreatedBy,
    emailVerified: Boolean(this.emailVerifiedAt),
    mustChangePassword: Boolean(this.mustChangePassword),
    mobileVerified: Boolean(this.mobileVerifiedAt),
    alerts: { smsInterests: this.alerts?.smsInterests !== false, smsNewProfiles: Boolean(this.alerts?.smsNewProfiles), email: this.alerts?.email !== false, push: this.alerts?.push !== false, pushNewProfiles: Boolean(this.alerts?.pushNewProfiles) },
    status: this.status,
    createdAt: this.createdAt,
  };
};

module.exports = model('User', userSchema);
module.exports.USER_STATUSES = USER_STATUSES;
