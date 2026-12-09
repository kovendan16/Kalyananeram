/**
 * Vercel serverless entry: the whole Express API runs as one function, served at /api/*.
 * The database connection and one-time startup tasks are reused across warm invocations.
 */
const { createApp } = require('../server/src/app');
const { connectDb } = require('../server/src/config/db');

let ready = null;
function init() {
  if (!ready) {
    ready = (async () => {
      await connectDb();
      await require('../server/scripts/migrate').migrate();
      await require('../server/scripts/create-admin').ensureFirstAdmin();
    })().catch((err) => {
      ready = null; // retry on the next request
      throw err;
    });
  }
  return ready;
}

const app = createApp();

module.exports = async (req, res) => {
  try {
    await init();
  } catch (err) {
    console.error('[api] startup failed:', err.message);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: { code: 'UNAVAILABLE', message: 'Service is starting up or the database is unreachable. Try again shortly.' } }));
  }
  return app(req, res);
};
