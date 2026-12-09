const { Schema, model } = require('mongoose');

const OTP_PURPOSES = ['verify_email', 'verify_mobile', 'reset_password', 'login', 'change_email', 'change_mobile'];

const otpSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    channel: { type: String, enum: ['email', 'mobile'], required: true },
    destination: { type: String, required: true }, // normalised email / E.164 mobile
    purpose: { type: String, enum: OTP_PURPOSES, required: true },
    codeHash: { type: String, required: true }, // HMAC(pepper, code) - never the raw code
    attempts: { type: Number, default: 0 },
    consumedAt: Date,
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
otpSchema.index({ user: 1, purpose: 1, createdAt: -1 });

module.exports = model('OtpCode', otpSchema);
module.exports.OTP_PURPOSES = OTP_PURPOSES;
