const crypto = require('crypto');
const { parsePhoneNumberFromString } = require('libphonenumber-js');

class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');
const hmac = (secret, value) => crypto.createHmac('sha256', secret).update(String(value)).digest('hex');
const randomToken = (bytes = 48) => crypto.randomBytes(bytes).toString('base64url');
const randomDigits = (len = 6) => {
  let out = '';
  for (let i = 0; i < len; i += 1) out += crypto.randomInt(0, 10);
  return out;
};
const safeEqual = (a, b) => {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
};

/** Whole years between dob and `now`. */
function ageFromDob(dob, now = new Date()) {
  const d = new Date(dob);
  let age = now.getUTCFullYear() - d.getUTCFullYear();
  const m = now.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age -= 1;
  return age;
}

/** Mongo dob filter for an inclusive age range. */
function dobFilterForAge(minAge, maxAge, now = new Date()) {
  const f = {};
  const shift = (years) => {
    const d = new Date(Date.UTC(now.getUTCFullYear() - years, now.getUTCMonth(), now.getUTCDate()));
    return d;
  };
  if (minAge != null) f.$lte = shift(minAge); // born on/before today - minAge
  if (maxAge != null) f.$gt = shift(maxAge + 1); // born after today - (maxAge+1)
  return f;
}

/** Normalises a mobile to E.164 (defaults to India). Returns null when invalid. */
function normalizeMobile(input) {
  if (!input) return null;
  const parsed = parsePhoneNumberFromString(String(input).trim(), 'IN');
  return parsed && parsed.isValid() ? parsed.number : null;
}

const normalizeEmail = (input) => String(input || '').trim().toLowerCase();
const isEmail = (input) => String(input || '').includes('@');
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function maskEmail(email) {
  const [u, d] = String(email).split('@');
  return `${u.slice(0, 2)}${'*'.repeat(Math.max(1, u.length - 2))}@${d}`;
}
function maskMobile(mobile) {
  const s = String(mobile);
  return `${s.slice(0, 3)}******${s.slice(-2)}`;
}

module.exports = {
  AppError,
  sha256,
  hmac,
  randomToken,
  randomDigits,
  safeEqual,
  ageFromDob,
  dobFilterForAge,
  normalizeMobile,
  normalizeEmail,
  isEmail,
  escapeRegex,
  maskEmail,
  maskMobile,
};
