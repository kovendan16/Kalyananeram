const env = require('../config/env');
const { OtpCode } = require('../models');
const notifications = require('./notifications');
const { AppError, hmac, randomDigits, safeEqual } = require('../utils');

const hashCode = (code, purpose, destination) => hmac(env.otp.pepper, `${purpose}:${destination}:${code}`);

/**
 * Issues a fresh OTP (invalidating older unconsumed ones for the same purpose) and sends it.
 * Returns { devOtp } only when DEV exposure is enabled (never in production).
 */
async function issueOtp({ user, channel, destination, purpose }) {
  const latest = await OtpCode.findOne({ user: user._id, purpose }).sort({ createdAt: -1 });
  if (latest && env.otp.resendCooldownSeconds > 0) {
    const waited = (Date.now() - latest.createdAt.getTime()) / 1000;
    if (waited < env.otp.resendCooldownSeconds) {
      throw new AppError(429, 'OTP_COOLDOWN', `Please wait ${Math.ceil(env.otp.resendCooldownSeconds - waited)}s before requesting another code.`);
    }
  }
  await OtpCode.updateMany({ user: user._id, purpose, consumedAt: null }, { $set: { consumedAt: new Date() } });

  const code = randomDigits(6);
  await OtpCode.create({
    user: user._id,
    channel,
    destination,
    purpose,
    codeHash: hashCode(code, purpose, destination),
    expiresAt: new Date(Date.now() + env.otp.ttlMinutes * 60 * 1000),
  });
  await notifications.sendOtp({ channel, destination, code, purpose });
  return env.devExposeOtp ? { devOtp: code } : {};
}

/** Verifies and consumes an OTP. Throws on any failure with a generic message. */
async function consumeOtp({ user, purpose, code }) {
  const otp = await OtpCode.findOne({ user: user._id, purpose, consumedAt: null }).sort({ createdAt: -1 });
  const invalid = new AppError(400, 'OTP_INVALID', 'The code is invalid or has expired.');
  if (!otp || otp.expiresAt < new Date()) throw invalid;
  if (otp.attempts >= env.otp.maxAttempts) {
    throw new AppError(429, 'OTP_TOO_MANY_ATTEMPTS', 'Too many attempts. Request a new code.');
  }
  const ok = safeEqual(otp.codeHash, hashCode(String(code), purpose, otp.destination));
  if (!ok) {
    otp.attempts += 1;
    await otp.save();
    throw invalid;
  }
  otp.consumedAt = new Date();
  await otp.save();
  return otp;
}

module.exports = { issueOtp, consumeOtp };
