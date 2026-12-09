const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');
const env = require('./env');

let memoryServer = null;
let shuttingDown = false; // planned shutdowns shouldn't print "disconnected" warnings

/** Hides the password in a connection string before printing it. */
function safeUri(uri) {
  return uri.replace(/\/\/([^:/@]+):([^@]+)@/, '//$1:****@');
}

/** Prints connection status changes (drops, reconnects, errors) to the terminal. Not in tests. */
function watchConnection() {
  if (env.isTest) return;
  const c = mongoose.connection;
  c.on('disconnected', () => !shuttingDown && console.warn('[db] ⚠️  MongoDB disconnected - retrying automatically…'));
  c.on('reconnected', () => console.log('[db] ✅ MongoDB reconnected'));
  c.on('error', (err) => console.error(`[db] ❌ MongoDB error: ${err.message}`));
}

/** Plain-language hints for the most common connection failures. */
function hintFor(err) {
  const m = `${err?.message || ''} ${err?.cause?.message || ''}`;
  if (/ENOTFOUND|querySrv|getaddrinfo/i.test(m)) return 'The cluster address in MONGO_URI looks wrong, or there is no internet connection.';
  if (/auth|authentication failed|bad auth/i.test(m)) return 'Wrong database username or password in MONGO_URI (Atlas: Database Access).';
  if (/whitelist|IP|Server selection timed out|ETIMEDOUT|ECONNREFUSED/i.test(m))
    return 'Could not reach MongoDB. On Atlas, add your IP under Network Access; for a local MongoDB, make sure it is running.';
  if (/Invalid scheme|mongodb\+srv|URI/i.test(m)) return 'MONGO_URI must start with mongodb:// or mongodb+srv://';
  return 'Check MONGO_URI in server/.env.';
}

/**
 * Connects to MONGO_URI. In development, when MONGO_URI is unset, starts a local
 * MongoDB (mongodb-memory-server) with data persisted under server/.data so the app
 * runs with zero setup. Never used in production.
 */
async function connectDb() {
  let uri = env.mongoUri;
  let kind = 'MONGO_URI';
  if (!uri) {
    if (env.isProd) throw new Error('MONGO_URI is required in production');
    const { MongoMemoryServer } = require('mongodb-memory-server');
    const dbPath = path.join(__dirname, '../../.data/mongo');
    fs.mkdirSync(dbPath, { recursive: true });
    memoryServer = await MongoMemoryServer.create({ instance: { dbPath, storageEngine: 'wiredTiger', port: 27027 } });
    uri = memoryServer.getUri('kalyana_neram');
    kind = 'built-in dev database';
    if (!env.isTest) console.log('[db] MONGO_URI is empty - starting the built-in development database (data in server/.data)');
  }

  if (!env.isTest) console.log(`[db] Connecting to ${kind}: ${safeUri(uri)} …`);
  try {
    // If the connection string doesn't name a database (".../?retryWrites..."), use ours instead of MongoDB's "test".
    const hasDbName = /^mongodb(\+srv)?:\/\/[^/]+\/[^/?]+/.test(uri);
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000, ...(hasDbName ? {} : { dbName: env.mongoDbName }) });
  } catch (err) {
    console.error('\n[db] ❌ MongoDB NOT connected');
    console.error(`[db]    Reason: ${err.message}`);
    console.error(`[db]    Hint:   ${hintFor(err)}\n`);
    throw err;
  }
  await mongoose.connection.syncIndexes().catch(() => {});
  watchConnection(); // from now on, report drops and reconnects

  if (!env.isTest) {
    const { host, port, name } = mongoose.connection;
    const where = memoryServer ? 'built-in dev database (temporary, local only)' : 'your MongoDB (real data)';
    console.log(`[db] ✅ MongoDB connected - ${where}`);
    console.log(`[db]    host: ${host}${port ? `:${port}` : ''}   database: ${name}`);
  }
  return mongoose.connection;
}

async function disconnectDb() {
  shuttingDown = true;
  await mongoose.disconnect();
  if (!env.isTest) console.log('[db] MongoDB connection closed');
  if (memoryServer) await memoryServer.stop();
}

module.exports = { connectDb, disconnectDb };
