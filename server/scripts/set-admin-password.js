/**
 * Sets an existing admin's password from server/.env (ADMIN_EMAIL + ADMIN_PASSWORD) and clears any lockout.
 * Editing .env alone does not change a password: the first admin is only created from .env once.
 *
 *   npm run set-admin-password
 */
const bcrypt = require('bcryptjs');
const { connectDb, disconnectDb } = require('../src/config/db');
const { Admin } = require('../src/models');

(async () => {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in server/.env first');
  await connectDb();
  const admin = await Admin.findOne({ email: ADMIN_EMAIL.trim().toLowerCase() });
  if (!admin) throw new Error(`No admin with email ${ADMIN_EMAIL}. (Admins: ${(await Admin.find({}, { email: 1 })).map((a) => a.email).join(', ') || 'none'})`);
  admin.passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);
  admin.failedLoginCount = 0;
  admin.lockUntil = undefined;
  if (admin.status && admin.status !== 'active') console.warn(`[admin] note: this admin's status is "${admin.status}"`);
  await admin.save();
  if (ADMIN_PASSWORD.length < 12) console.warn('[admin] note: this password is shorter than 12 characters; consider a longer one.');
  console.log(`[admin] ✅ password updated for ${admin.email} — log in at /admin`);
  await disconnectDb();
})().catch(async (err) => {
  console.error(`[admin] ❌ ${err.message}`);
  await disconnectDb().catch(() => {});
  process.exit(1);
});
