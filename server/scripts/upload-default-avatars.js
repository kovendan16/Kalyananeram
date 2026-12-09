/**
 * Uploads the two default avatars (client/public/default-*.png) to Cloudinary as PUBLIC images
 * (they are the same for everyone - no signed URLs needed). Re-run after changing the images.
 *   npm run upload-default-avatars
 */
const path = require('path');
const env = require('../src/config/env');
const { getDriver } = require('../src/services/storage');

(async () => {
  try {
    const cloudinary = getDriver('cloudinary').client();
    for (const name of ['default-male', 'default-female']) {
      const file = path.join(__dirname, '../../client/public', `${name}.png`);
      const r = await cloudinary.uploader.upload(file, { public_id: `${env.storage.cloudinary.folder}/defaults/${name}`, type: 'upload', overwrite: true, invalidate: true, resource_type: 'image' });
      console.log(`Uploaded ${name}: ${r.secure_url}`);
    }
    console.log(`\nIn client/.env set:\nVITE_CLOUDINARY_CLOUD_NAME=${env.storage.cloudinary.cloudName}\nVITE_CLOUDINARY_FOLDER=${env.storage.cloudinary.folder}`);
  } catch (err) {
    console.error(`Failed: ${err.message || err.error?.message || JSON.stringify(err)}`);
    process.exit(1);
  }
})();
