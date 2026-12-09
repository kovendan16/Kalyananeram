/**
 * Idempotent data migrations, run automatically at server start. Each step only touches documents
 * that still need it, so running it repeatedly is safe.
 */
const mongoose = require('mongoose');

// Annual (lakh/yr) band -> closest monthly band.
const ANNUAL_TO_MONTHLY = {
  prefer_not_to_say: 'prefer_not_to_say',
  below_3l: 'below_25k',
  '3l_6l': '25k_50k',
  '6l_10l': '50k_75k',
  '10l_20l': '1l_2l',
  '20l_35l': '2l_5l',
  '35l_50l': '2l_5l',
  '50l_1cr': 'above_5l',
  above_1cr: 'above_5l',
};

async function migrate() {
  const profiles = mongoose.connection.collection('matrimonialprofiles');
  let changed = 0;

  // 2026-12: annual income -> monthly income
  const legacy = profiles.find({ annualIncome: { $exists: true } });
  for await (const p of legacy) {
    const monthly = p.monthlyIncome || ANNUAL_TO_MONTHLY[p.annualIncome] || 'prefer_not_to_say';
    await profiles.updateOne({ _id: p._id }, { $set: { monthlyIncome: monthly }, $unset: { annualIncome: '' } });
    changed += 1;
  }

  // 2026-12: demo members opt in to the public showcase (real members default to off)
  const users = mongoose.connection.collection('users');
  const demoIds = await users.distinct('_id', { email: { $regex: /(@kalyananeram\.test|@demo\.kn)$/ } });
  if (demoIds.length) {
    const r = await profiles.updateMany({ user: { $in: demoIds }, showInPublicShowcase: { $exists: false } }, { $set: { showInPublicShowcase: true } });
    changed += r.modifiedCount;
    // Demo members get lifestyle answers so lifestyle filters/must-haves have something to work with.
    const habits = ['no', 'no', 'occasionally', 'no', 'yes'];
    let i = 0;
    for await (const p of profiles.find({ user: { $in: demoIds }, smoking: { $exists: false } }, { projection: { _id: 1 } })) {
      await profiles.updateOne({ _id: p._id }, { $set: { smoking: i % 7 === 3 ? 'occasionally' : 'no', drinking: habits[i % habits.length] } });
      i += 1;
      changed += 1;
    }
  }

  // 2026-12: demo members use the default picture instead of generated portraits (runs once).
  const done = mongoose.connection.collection('migrations');
  if (demoIds.length && !(await done.findOne({ _id: 'demo-photos-removed-v1' }))) {
    const fsp = require('fs/promises');
    const { localDriver } = require('../src/services/storage');
    const photos = mongoose.connection.collection('profilephotos');
    let n = 0;
    for await (const ph of photos.find({ user: { $in: demoIds } })) {
      if (ph.storage?.driver === 'local') await fsp.rm(localDriver.filePath(ph.storage.key), { force: true });
      await photos.deleteOne({ _id: ph._id });
      n += 1;
    }
    if (n) await profiles.updateMany({ user: { $in: demoIds } }, { $set: { hasPhoto: false }, $pull: { completedSteps: 'photos' } });
    await done.insertOne({ _id: 'demo-photos-removed-v1', at: new Date() });
    if (n) console.log(`[migrate] removed ${n} demo photo(s) - demo members now show the default picture`);
  }

  // 2026-12: physical status defaults to "normal" for profiles created before the field existed
  const ps = await profiles.updateMany({ physicalStatus: { $exists: false } }, { $set: { physicalStatus: 'normal' } });
  changed += ps.modifiedCount;

  // 2026-12: simple sequential profile IDs (KN001, KN002 …). Older random IDs are renumbered by join date.
  const counters = mongoose.connection.collection('counters');
  const numeric = /^KN\d{3,}$/;
  let maxSeq = 0;
  for await (const p of profiles.find({ profileCode: numeric }, { projection: { profileCode: 1 } })) {
    maxSeq = Math.max(maxSeq, Number(p.profileCode.slice(2)));
  }
  const counter = await counters.findOne({ _id: 'profileCode' });
  let seq = Math.max(maxSeq, counter?.seq || 0);
  const reports = mongoose.connection.collection('userreports');
  let renumbered = 0;
  for await (const p of profiles.find({ profileCode: { $not: numeric } }).sort({ createdAt: 1, _id: 1 })) {
    seq += 1;
    const code = `KN${String(seq).padStart(3, '0')}`;
    await profiles.updateOne({ _id: p._id }, { $set: { profileCode: code } });
    if (p.profileCode) await reports.updateMany({ reportedProfileCode: p.profileCode }, { $set: { reportedProfileCode: code } });
    renumbered += 1;
  }
  if (seq !== (counter?.seq || 0)) await counters.updateOne({ _id: 'profileCode' }, { $set: { seq } }, { upsert: true });
  if (renumbered) console.log(`[migrate] gave ${renumbered} profile(s) simple IDs (now up to KN${String(seq).padStart(3, '0')})`);

  // 2026-12: home-page showcase becomes opt-OUT - existing profiles are included once (members can switch it off).
  if (!(await mongoose.connection.collection('migrations').findOne({ _id: 'showcase-optout-v1' }))) {
    const r = await profiles.updateMany({ showInPublicShowcase: { $ne: true } }, { $set: { showInPublicShowcase: true } });
    await mongoose.connection.collection('migrations').insertOne({ _id: 'showcase-optout-v1', at: new Date() });
    if (r.modifiedCount) console.log(`[migrate] ${r.modifiedCount} profile(s) now shown in home-page "Recently joined"`);
  }

  // 2026-12: accounts banned before ban-tracking existed get their email/mobile blocked too.
  const banned = await users.find({ status: 'banned' }).toArray();
  if (banned.length) {
    const { recordBan } = require('../src/services/ban.service');
    const tracked = new Set((await mongoose.connection.collection('bannedidentifiers').distinct('user')).map(String));
    let added = 0;
    for (const u of banned) {
      if (tracked.has(String(u._id))) continue;
      await recordBan(u, { reason: u.statusReason });
      added += 1;
    }
    if (added) console.log(`[migrate] blocked re-registration for ${added} previously banned account(s)`);
  }

  // 2026-12: notifications arrive - shortlists made before then get a "shortlisted you" notification once.
  const migrations = mongoose.connection.collection('migrations');
  if (!(await migrations.findOne({ _id: 'shortlist-notifications-v1' }))) {
    const notifications = mongoose.connection.collection('notifications');
    let added = 0;
    for await (const sl of mongoose.connection.collection('shortlists').find({})) {
      const r = await notifications.updateOne(
        { user: sl.saved, actor: sl.user, type: 'shortlisted' },
        { $setOnInsert: { user: sl.saved, actor: sl.user, type: 'shortlisted', readAt: null, createdAt: sl.createdAt || new Date() } },
        { upsert: true }
      );
      if (r.upsertedCount) added += 1;
    }
    await migrations.insertOne({ _id: 'shortlist-notifications-v1', at: new Date() });
    if (added) console.log(`[migrate] created ${added} "shortlisted you" notification(s) for existing shortlists`);
  }

  // 2026-12: email becomes optional - the unique email index must skip accounts without one.
  const emailIdx = (await users.indexes()).find((i) => i.name === 'email_1');
  if (emailIdx && !emailIdx.sparse) {
    await users.dropIndex('email_1');
    await users.createIndex({ email: 1 }, { unique: true, sparse: true, name: 'email_1' });
    console.log('[migrate] email is now optional (unique index rebuilt as sparse)');
  }

  if (changed) console.log(`[migrate] updated ${changed} profile document(s)`);
}

module.exports = { migrate };
