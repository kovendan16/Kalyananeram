/**
 * Sends one test message through the configured provider, to check your Brevo / Fast2SMS setup.
 *   npm run test-notify -- email you@example.com
 *   npm run test-notify -- sms 9876543210
 */
const env = require('../src/config/env');
const notifications = require('../src/services/notifications');
const { normalizeMobile } = require('../src/utils');

(async () => {
  const [channel, to] = process.argv.slice(2);
  if (!['email', 'sms'].includes(channel) || !to) {
    console.log('Usage: npm run test-notify -- email you@example.com   |   npm run test-notify -- sms 9876543210');
    process.exit(1);
  }
  try {
    if (channel === 'email') {
      console.log(`Sending test email via "${env.email.provider}"...`);
      await notifications.email.send({ to, subject: 'Kalyana Neram test email', text: 'If you can read this, email sending works.' });
    } else {
      const mobile = normalizeMobile(to);
      if (!mobile) throw new Error('Not a valid mobile number');
      console.log(`Sending test SMS via "${env.sms.provider}"...`);
      await notifications.sms.send({ to: mobile, otp: '123456', text: '123456 is your Kalyana Neram test code. Do not share.' });
    }
    console.log('Sent. (With the "console" provider nothing leaves this computer - it is only printed above.)');
  } catch (err) {
    console.error(`Failed: ${err.message}`);
    process.exit(1);
  }
})();
