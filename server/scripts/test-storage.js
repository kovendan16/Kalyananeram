/**
 * Checks the Cloudinary setup: uploads a tiny image as "authenticated", makes a signed URL,
 * downloads it, then deletes it.   npm run test-storage
 */
const sharp = require('sharp');
const env = require('../src/config/env');
const { getDriver } = require('../src/services/storage');

(async () => {
  try {
    const driver = getDriver('cloudinary');
    console.log(`Cloud: ${env.storage.cloudinary.cloudName || '(not set)'} · folder: ${env.storage.cloudinary.folder}`);
    const img = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#7b1e2e' } }).webp().toBuffer();
    const { key } = await driver.save(img, { folder: 'connection-test' });
    console.log('1. Upload OK:', key);
    const url = driver.signedUrl({ storage: { key }, format: 'webp' });
    const res = await fetch(url);
    console.log(`2. Signed URL ${res.ok ? 'OK' : `FAILED (${res.status})`}`);
    const open = await fetch(url.replace(/\/s--[^/]+--/, ''));
    console.log(`3. Unsigned URL blocked: ${open.ok ? 'NO - check delivery settings' : 'yes (private, as intended)'}`);
    await driver.remove(key);
    console.log('4. Delete OK');
    console.log(`\nCloudinary works.${env.storage.driver === 'cloudinary' ? '' : ' Set STORAGE_DRIVER=cloudinary in server/.env and restart to start using it.'}`);
  } catch (err) {
    console.error(`Failed: ${err.message || err.error?.message || JSON.stringify(err)}`);
    process.exit(1);
  }
})();
