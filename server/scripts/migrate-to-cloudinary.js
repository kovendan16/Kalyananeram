/**
 * Copies photos, horoscope documents and report screenshots stored on this computer (driver "local")
 * to Cloudinary and points the database at the new copies. Local files are kept as a backup.
 * Safe to run more than once (only "local" records are moved).   npm run migrate-to-cloudinary
 */
const fs = require('fs/promises');
const env = require('../src/config/env');
const { ProfilePhoto, MatrimonialProfile, ReportEvidence } = require('../src/models');
const { getDriver, localDriver } = require('../src/services/storage');
const { connectDb, disconnectDb } = require('../src/config/db');

(async () => {
  const cloud = getDriver('cloudinary');
  cloud.client(); // fails early if credentials are missing
  console.log(`Uploading to Cloudinary cloud "${env.storage.cloudinary.cloudName}"…`);
  await connectDb();
  const counts = { photos: 0, horoscope: 0, evidence: 0, missing: 0, failed: 0 };
  const move = async (key, folder) => {
    const buf = await fs.readFile(localDriver.filePath(key)).catch(() => null);
    if (!buf) {
      counts.missing += 1;
      return null;
    }
    return (await cloud.save(buf, { folder })).key;
  };

  for (const p of await ProfilePhoto.find({ 'storage.driver': 'local' })) {
    try {
      const key = await move(p.storage.key, 'photos');
      if (key) {
        p.storage = { driver: 'cloudinary', key };
        await p.save();
        counts.photos += 1;
      }
    } catch (err) {
      counts.failed += 1;
      console.warn(`photo ${p._id}: ${err.message}`);
    }
  }
  for (const prof of await MatrimonialProfile.find({ 'horoscope.document.driver': 'local' })) {
    try {
      const key = await move(prof.horoscope.document.key, 'horoscope');
      if (key) {
        prof.horoscope.document.driver = 'cloudinary';
        prof.horoscope.document.key = key;
        await prof.save();
        counts.horoscope += 1;
      }
    } catch (err) {
      counts.failed += 1;
      console.warn(`horoscope ${prof.profileCode}: ${err.message}`);
    }
  }
  for (const ev of await ReportEvidence.find({ 'storage.driver': 'local' })) {
    try {
      const key = await move(ev.storage.key, 'evidence');
      if (key) {
        ev.storage = { driver: 'cloudinary', key };
        await ev.save();
        counts.evidence += 1;
      }
    } catch (err) {
      counts.failed += 1;
      console.warn(`evidence ${ev._id}: ${err.message}`);
    }
  }
  console.log(`Moved to Cloudinary: ${counts.photos} photos, ${counts.horoscope} horoscope files, ${counts.evidence} report screenshots.`);
  if (counts.missing) console.log(`${counts.missing} records had no local file (skipped).`);
  if (counts.failed) console.log(`${counts.failed} failed - see warnings above; run again to retry.`);
  await disconnectDb();
})().catch((err) => {
  console.error(`Failed: ${err.message}`);
  process.exit(1);
});
