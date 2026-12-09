const http = require('http');
const env = require('./config/env');
const { connectDb, disconnectDb } = require('./config/db');
const { createApp } = require('./app');

async function main() {
  await connectDb();
  await require('../scripts/migrate').migrate();
  if (!env.isProd && process.env.SEED_DEMO !== 'false') {
    const { User } = require('./models');
    if ((await User.countDocuments()) === 0) await require('../scripts/seed').seedDemo();
  }
  await require('../scripts/create-admin').ensureFirstAdmin();
  console.log(`[server] email/mobile OTP verification: ${env.otp.required ? 'ON' : 'OFF (accounts are usable immediately, shown as unverified)'}`);
  const app = createApp();
  const server = http.createServer(app);
  server.listen(env.port, () => console.log(`[server] Kalyana Neram API listening on http://localhost:${env.port}`));

  const shutdown = async () => {
    server.close();
    await disconnectDb();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[server] failed to start:', err);
  process.exit(1);
});
