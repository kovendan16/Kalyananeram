/**
 * Creates an admin (use it once to bootstrap the first Super Admin; add others from the console).
 *
 *   ADMIN_NAME="Your Name" ADMIN_EMAIL=you@company.com ADMIN_PASSWORD='long-secret-123' npm run create-admin
 *   (optional) ADMIN_ROLE=super_admin | verification_manager | moderator | support_agent
 */
const bcrypt = require('bcryptjs');
const { connectDb, disconnectDb } = require('../src/config/db');
const { Admin } = require('../src/models');
const { ROLE_KEYS } = require('../src/constants/permissions');

const DEV_ADMIN = { name: 'Dev Super Admin', email: 'superadmin@kalyananeram.local', password: 'Admin@123456', role: 'super_admin' }; // 12+ chars (admin rule)

async function createAdmin({ name, email, password, role = 'super_admin' }) {
  if (!name || !email || !password) throw new Error('ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD are required');
  if (password.length < 12) throw new Error('Admin password needs at least 12 characters');
  if (!ROLE_KEYS.includes(role)) throw new Error(`ADMIN_ROLE must be one of ${ROLE_KEYS.join(', ')}`);
  if (await Admin.exists({ email: email.toLowerCase() })) throw new Error(`Admin ${email} already exists`);
  return Admin.create({ name, email, role, passwordHash: await bcrypt.hash(password, 12) });
}

/**
 * Ensures a first Super Admin exists. Uses ADMIN_NAME / ADMIN_EMAIL / ADMIN_PASSWORD from .env when set;
 * otherwise (development only) the well-known dev account.
 */
async function ensureFirstAdmin() {
  if (await Admin.exists({})) return;
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (ADMIN_EMAIL && ADMIN_PASSWORD) {
    try {
      await createAdmin({ name: ADMIN_NAME || 'Super Admin', email: ADMIN_EMAIL, password: ADMIN_PASSWORD, role: 'super_admin' });
      console.log(`[admin] ✅ created first Super Admin ${ADMIN_EMAIL} (from .env)`);
    } catch (err) {
      // Don't take the whole app down over the admin bootstrap - explain and carry on.
      console.warn(`[admin] ⚠️  First admin NOT created: ${err.message}`);
      console.warn('[admin]    Fix ADMIN_PASSWORD in server/.env (at least 12 characters), then restart.');
    }
    return;
  }
  if (require('../src/config/env').isProd) return;
  try {
    await createAdmin(DEV_ADMIN);
  } catch (err) {
    console.warn(`[admin] ⚠️  Dev admin NOT created: ${err.message}`);
    return;
  }
  console.log(`[admin] dev Super Admin: ${DEV_ADMIN.email} / ${DEV_ADMIN.password}  ->  http://localhost:5173/admin`);
}
const ensureDevAdmin = ensureFirstAdmin;

module.exports = { createAdmin, ensureFirstAdmin, ensureDevAdmin, DEV_ADMIN };

if (require.main === module) {
  (async () => {
    await connectDb();
    const a = await createAdmin({ name: process.env.ADMIN_NAME, email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD, role: process.env.ADMIN_ROLE });
    console.log(`Created ${a.role} ${a.email}`);
    await disconnectDb();
  })().catch(async (err) => {
    console.error(err.message);
    await disconnectDb().catch(() => {});
    process.exit(1);
  });
}
