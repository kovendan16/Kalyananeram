/**
 * Provider-agnostic notification service. Swap providers with EMAIL_PROVIDER / SMS_PROVIDER.
 * Each provider implements send(message) and nothing else, so adding SES, Twilio, Gupshup etc.
 * means adding one file here.
 */
const env = require('../../config/env');
const { maskEmail, maskMobile } = require('../../utils');

const consoleEmail = {
  async send({ to, subject, text }) {
    if (!env.isTest) console.log(`[email:console] to=${maskEmail(to)} subject="${subject}"\n${text}\n`);
    return { provider: 'console', accepted: true };
  },
};

const smtpEmail = {
  async send({ to, subject, text, html }) {
    // nodemailer is optional; installed only when SMTP is used.
    // eslint-disable-next-line global-require, import/no-unresolved
    const nodemailer = require('nodemailer');
    if (!smtpEmail.transport) {
      smtpEmail.transport = nodemailer.createTransport({
        host: env.email.smtp.host,
        port: env.email.smtp.port,
        secure: env.email.smtp.port === 465,
        auth: { user: env.email.smtp.user, pass: env.email.smtp.pass },
      });
    }
    await smtpEmail.transport.sendMail({ from: env.email.from, to, subject, text, html });
    return { provider: 'smtp', accepted: true };
  },
};

/** "Name <email@x>" -> { name, email } */
function parseFrom(from) {
  const m = /^\s*"?([^"<]*)"?\s*<([^>]+)>\s*$/.exec(from || '');
  return m ? { name: m[1].trim() || undefined, email: m[2].trim() } : { email: String(from).trim() };
}

async function brevoPost(path, body) {
  const res = await fetch(`https://api.brevo.com/v3${path}`, {
    method: 'POST',
    headers: { 'api-key': env.brevo.apiKey, 'Content-Type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const hint = { 401: 'API key is wrong or missing (BREVO_API_KEY)', 402: 'not enough credits - buy SMS credits in Brevo', 400: 'bad request (check sender / number / verified sender email)' }[res.status];
    throw new Error(`Brevo error ${res.status}: ${data.message || data.code || 'unknown'}${hint ? ` - ${hint}` : ''}`);
  }
  return res.json().catch(() => ({}));
}

/** Brevo transactional email. The sender (EMAIL_FROM) must be a verified sender in your Brevo account. */
const brevoEmail = {
  async send({ to, subject, text, html }) {
    await brevoPost('/smtp/email', { sender: parseFrom(env.email.from), to: [{ email: to }], subject, textContent: text, ...(html ? { htmlContent: html } : {}) });
    return { provider: 'brevo', accepted: true };
  },
};

/**
 * Brevo transactional SMS - POST /v3/transactionalSMS/send (201 { messageId }).
 * Uses prepaid SMS credits. recipient = country code + number, no "+". sender: max 11 letters / 15 digits.
 */
const brevoSms = {
  async send({ to, text, otp }) {
    const data = await brevoPost('/transactionalSMS/send', {
      sender: env.brevo.smsSender.slice(0, 11),
      recipient: to.replace(/\D/g, ''),
      content: text,
      type: 'transactional',
      tag: otp ? 'otp' : 'alert',
      unicodeEnabled: false,
    });
    return { provider: 'brevo', accepted: true, messageId: data.messageId };
  },
};

/**
 * Your own Android phone as the SMS sender ("SMS Gateway for Android" app, docs.sms-gate.app).
 * Cloud mode: https://api.sms-gate.app/3rdparty/v1/message - Local mode: http://<phone-ip>:8080/message
 * Basic auth with the username/password shown in the app. Testing only - not for production OTPs in India.
 */
const androidSms = {
  async send({ to, text }) {
    const { url, username, password } = env.sms.android;
    if (!username || !password) throw new Error('Android SMS: set ANDROID_SMS_USERNAME and ANDROID_SMS_PASSWORD from the app');
    const post = (target) =>
      fetch(target, {
        method: 'POST',
        headers: { Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ textMessage: { text }, phoneNumbers: [to] }), // to is +91XXXXXXXXXX
        signal: AbortSignal.timeout(15000),
      });
    let res = await post(url);
    // the docs show both /message and /messages - try the other spelling once
    if (res.status === 404) res = await post(url.endsWith('/messages') ? url.slice(0, -1) : `${url}s`);
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      const hint = { 401: 'wrong username/password - copy them again from the app' }[res.status];
      throw new Error(`Android SMS error ${res.status}: ${body.slice(0, 200)}${hint ? ` - ${hint}` : ''}`);
    }
    const data = await res.json().catch(() => ({}));
    return { provider: 'android', accepted: true, id: data.id, state: data.state };
  },
};

/**
 * Twilio Programmable SMS - POST /2010-04-01/Accounts/{AccountSid}/Messages.json (form-encoded, 201).
 * Trial accounts can only send to numbers verified in the Twilio console, with a "Sent from your Twilio trial account" prefix.
 */
const twilioSms = {
  async send({ to, text }) {
    const t = env.sms.twilio;
    const user = t.apiKeySid || t.accountSid;
    const pass = t.apiKeySid ? t.apiKeySecret : t.authToken;
    if (!t.accountSid || !user || !pass) throw new Error('Twilio: set TWILIO_ACCOUNT_SID and TWILIO_API_KEY_SID + TWILIO_API_KEY_SECRET (or TWILIO_AUTH_TOKEN)');
    if (!t.from && !t.messagingServiceSid) throw new Error('Twilio: set TWILIO_FROM (your Twilio number) or TWILIO_MESSAGING_SERVICE_SID');
    const body = new URLSearchParams({ To: to, Body: text, ...(t.messagingServiceSid ? { MessagingServiceSid: t.messagingServiceSid } : { From: t.from }) });
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(t.accountSid)}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const hint = { 20003: 'wrong Account SID / API key / secret', 21608: 'trial account: verify this phone number in the Twilio console first', 21211: 'invalid "To" number', 21606: 'TWILIO_FROM is not an SMS-capable Twilio number on this account', 21408: 'SMS to this country is not enabled - turn on India in Messaging > Geo permissions' }[data.code];
      throw new Error(`Twilio error ${res.status}${data.code ? ` (${data.code})` : ''}: ${data.message || 'unknown'}${hint ? ` - ${hint}` : ''}`);
    }
    return { provider: 'twilio', accepted: true, sid: data.sid, status: data.status };
  },
};

const consoleSms = {
  async send({ to, text }) {
    if (!env.isTest) console.log(`[sms:console] to=${maskMobile(to)} ${text}`);
    return { provider: 'console', accepted: true };
  },
};

/** Fast2SMS (fast2sms.com). OTPs use its ready-made OTP route; alerts use FAST2SMS_ALERT_ROUTE. */
const fast2sms = {
  async send({ to, otp, text }) {
    const numbers = to.replace(/^\+91/, '').replace(/\D/g, '');
    const body = otp ? { route: 'otp', variables_values: otp, numbers } : { route: env.sms.fast2sms.alertRoute, message: text, language: 'english', numbers, ...(env.sms.fast2sms.senderId ? { sender_id: env.sms.fast2sms.senderId } : {}) };
    const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: { authorization: env.sms.fast2sms.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.return === false) throw new Error(`Fast2SMS error ${res.status}: ${data.message || 'unknown'}`);
    return { provider: 'fast2sms', accepted: true };
  },
};

const msg91Sms = {
  async send({ to, otp }) {
    if (!otp) return { provider: 'msg91', accepted: false }; // alerts need a separate MSG91 Flow template
    // MSG91 OTP API (DLT-registered template required in India).
    const res = await fetch('https://control.msg91.com/api/v5/otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', authkey: env.sms.msg91.authKey },
      body: JSON.stringify({ template_id: env.sms.msg91.templateId, mobile: to.replace('+', ''), otp }),
    });
    if (!res.ok) throw new Error(`MSG91 error ${res.status}`);
    return { provider: 'msg91', accepted: true };
  },
};

const emailProviders = { console: consoleEmail, brevo: brevoEmail, smtp: smtpEmail };
const smsProviders = { console: consoleSms, twilio: twilioSms, android: androidSms, brevo: brevoSms, fast2sms, msg91: msg91Sms };

const email = emailProviders[env.email.provider] || consoleEmail;
const sms = smsProviders[env.sms.provider] || consoleSms;

if (env.isProd && (env.email.provider === 'console' || env.sms.provider === 'console')) {
  console.warn('[notifications] WARNING: console provider in production - OTPs will not reach users.');
}

const BRAND = 'Kalyana Neram';

module.exports = {
  async sendOtp({ channel, destination, code, purpose }) {
    const action = purpose === 'reset_password' ? 'reset your password' : purpose === 'login' ? 'log in to Kalyana Neram' : `verify your ${channel}`;
    if (channel === 'email') {
      return email.send({
        to: destination,
        subject: `${BRAND}: your verification code`,
        text: `Your ${BRAND} code to ${action} is ${code}. It expires in ${env.otp.ttlMinutes} minutes. Never share this code with anyone.`,
      });
    }
    return sms.send({
      to: destination,
      otp: code,
      text: `${code} is your ${BRAND} code to ${action}. Valid ${env.otp.ttlMinutes} min. Do not share.`,
    });
  },
  email,
  sms,
};
