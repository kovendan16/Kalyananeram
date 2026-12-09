const path = require('path');
// Tests never read the developer's personal .env (they set their own environment).
if (process.env.NODE_ENV !== 'test') require('dotenv').config({ path: path.join(__dirname, '../../.env'), quiet: true });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';
const isTest = nodeEnv === 'test';

/** Required in production; falls back to a clearly-marked dev default elsewhere. */
function secret(name, devDefault) {
  const value = process.env[name];
  if (value) return value;
  if (isProd) throw new Error(`Missing required environment variable: ${name}`);
  return devDefault;
}

const env = {
  nodeEnv,
  isProd,
  isTest,
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI || '',
  mongoDbName: process.env.MONGO_DB_NAME || 'kalyana_neram', // used when MONGO_URI has no database name
  redisUrl: process.env.REDIS_URL || '',
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim()),
  trustProxy: process.env.TRUST_PROXY || (isProd ? '1' : 'loopback'),

  jwt: {
    accessSecret: secret('JWT_ACCESS_SECRET', 'dev-only-access-secret-change-me'),
    accessTtl: process.env.JWT_ACCESS_TTL || '15m',
    refreshTtlDays: Number(process.env.REFRESH_TTL_DAYS) || 30,
  },
  otp: {
    // OTP_VERIFICATION=false lets people register and use the app without email/mobile codes (temporary).
    // Nobody is marked "verified" while it's off - badges only reflect checks that really happened.
    required: process.env.OTP_VERIFICATION !== 'false',
    pepper: secret('OTP_PEPPER', 'dev-only-otp-pepper'),
    ttlMinutes: 10,
    maxAttempts: 5,
    resendCooldownSeconds: isTest ? 0 : 60,
  },
  // Exposes OTP codes in API responses so local dev/tests work without real email/SMS.
  // Hard-disabled in production regardless of the env var.
  devExposeOtp: !isProd && process.env.DEV_EXPOSE_OTP !== 'false',

  media: {
    signingSecret: secret('MEDIA_SIGNING_SECRET', 'dev-only-media-secret'),
    maxPhotoBytes: 5 * 1024 * 1024,
    maxPhotosPerUser: 5,
  },
  storage: {
    driver: process.env.STORAGE_DRIVER || 'local', // local | cloudinary
    localDir: process.env.LOCAL_UPLOAD_DIR || path.join(__dirname, '../../uploads'),
    cloudinary: {
      cloudName: process.env.CLOUDINARY_CLOUD_NAME,
      apiKey: process.env.CLOUDINARY_API_KEY,
      apiSecret: process.env.CLOUDINARY_API_SECRET,
      folder: process.env.CLOUDINARY_FOLDER || 'kalyana-neram',
    },
  },
  email: {
    provider: process.env.EMAIL_PROVIDER || 'console', // console | brevo | smtp
    from: process.env.EMAIL_FROM || 'Kalyana Neram <no-reply@kalyananeram.local>',
    smtp: {
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  },
  // Brevo (brevo.com): one API key for transactional email (free 300/day) and SMS (prepaid credits).
  brevo: {
    apiKey: process.env.BREVO_API_KEY,
    smsSender: process.env.BREVO_SMS_SENDER || 'KNeram', // max 11 letters/numbers
  },
  push: {
    publicKey: process.env.VAPID_PUBLIC_KEY,
    privateKey: process.env.VAPID_PRIVATE_KEY,
    subject: process.env.VAPID_SUBJECT || 'mailto:no-reply@kalyananeram.local',
  },
  sms: {
    provider: process.env.SMS_PROVIDER || 'console', // console | twilio | android | brevo | fast2sms | msg91
    // Twilio Programmable SMS. Auth with an API key (SK… + secret) or the account auth token.
    twilio: {
      accountSid: process.env.TWILIO_ACCOUNT_SID, // AC… (Twilio console home page)
      apiKeySid: process.env.TWILIO_API_KEY_SID, // SK…
      apiKeySecret: process.env.TWILIO_API_KEY_SECRET,
      authToken: process.env.TWILIO_AUTH_TOKEN, // alternative to the API key
      from: process.env.TWILIO_FROM, // your Twilio phone number, e.g. +15551234567
      messagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID, // MG… (alternative to TWILIO_FROM)
    },
    // "SMS Gateway for Android" app (sms-gate.app): sends from your own phone's SIM. Testing only.
    android: {
      url: process.env.ANDROID_SMS_URL || 'https://api.sms-gate.app/3rdparty/v1/message', // or http://<phone-ip>:8080/message on the same Wi-Fi
      username: process.env.ANDROID_SMS_USERNAME,
      password: process.env.ANDROID_SMS_PASSWORD,
    },
    // SMS alerts (new interest, interest accepted, new profiles). Each SMS costs money - capped per member per day.
    alerts: process.env.SMS_ALERTS !== 'false',
    dailyCap: Number(process.env.SMS_DAILY_CAP) || 5,
    fast2sms: {
      apiKey: process.env.FAST2SMS_API_KEY,
      alertRoute: process.env.FAST2SMS_ALERT_ROUTE || 'q', // 'q' quick SMS, or 'dlt' once templates are registered
      senderId: process.env.FAST2SMS_SENDER_ID,
    },
    msg91: {
      authKey: process.env.MSG91_AUTH_KEY,
      templateId: process.env.MSG91_OTP_TEMPLATE_ID,
    },
  },
};

module.exports = env;
