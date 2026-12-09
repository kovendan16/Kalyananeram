/**
 * Object storage abstraction for profile photos. Photos are never stored in MongoDB.
 *
 * Every driver returns *signed, short-lived* URLs, and URLs are only minted for viewers who
 * are allowed to see a photo (see profile.serializer). Raw storage keys never leave the server.
 *
 *   local       - files on disk, served by GET /api/media/:id with an HMAC signature (dev)
 *   cloudinary  - "authenticated" delivery type + signed URLs (production)
 */
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const env = require('../../config/env');
const { hmac, safeEqual } = require('../../utils');

const URL_TTL_SECONDS = 3600;

/** Expiry rounded to the hour so the same URL is reused (and browser-cached) within a window. */
function expiryWindow() {
  const now = Math.floor(Date.now() / 1000);
  return now - (now % URL_TTL_SECONDS) + 2 * URL_TTL_SECONDS;
}

const localDriver = {
  name: 'local',
  async save(buffer, { ext = 'webp' } = {}) {
    const key = `${crypto.randomUUID()}.${ext}`;
    await fs.mkdir(env.storage.localDir, { recursive: true });
    await fs.writeFile(path.join(env.storage.localDir, key), buffer);
    return { key };
  },
  async remove(key) {
    await fs.rm(path.join(env.storage.localDir, path.basename(key)), { force: true });
  },
  filePath(key) {
    return path.join(env.storage.localDir, path.basename(key));
  },
  /** route: "media" (profile photos) or "evidence" (report screenshots). The route is part of the signature. */
  signedUrl(obj, route = 'media') {
    const exp = expiryWindow();
    const sig = hmac(env.media.signingSecret, `${route}:${obj._id}:${exp}`);
    return `/api/${route}/${obj._id}?exp=${exp}&sig=${sig}`;
  },
  verifySignature(id, exp, sig, route = 'media') {
    if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
    return safeEqual(sig, hmac(env.media.signingSecret, `${route}:${id}:${exp}`));
  },
};

const cloudinaryDriver = {
  name: 'cloudinary',
  client() {
    // eslint-disable-next-line global-require, import/no-unresolved
    const { v2 } = require('cloudinary');
    const c = env.storage.cloudinary;
    if (!c.cloudName || !c.apiKey || !c.apiSecret) throw new Error('Cloudinary: set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in server/.env');
    v2.config({
      cloud_name: env.storage.cloudinary.cloudName,
      api_key: env.storage.cloudinary.apiKey,
      api_secret: env.storage.cloudinary.apiSecret,
      secure: true,
    });
    return v2;
  },
  save(buffer, { folder = 'photos' } = {}) {
    const cloudinary = this.client();
    return new Promise((resolve, reject) => {
      cloudinary.uploader
        .upload_stream({ folder: `${env.storage.cloudinary.folder}/${folder}`, type: 'authenticated', resource_type: 'image' }, (err, r) =>
          err ? reject(err) : resolve({ key: r.public_id })
        )
        .end(buffer);
    });
  },
  async remove(key) {
    await this.client().uploader.destroy(key, { type: 'authenticated', invalidate: true });
  },
  signedUrl(obj) {
    return this.client().url(obj.storage.key, { type: 'authenticated', sign_url: true, secure: true, format: obj.format || 'webp' });
  },
};

const drivers = { local: localDriver, cloudinary: cloudinaryDriver };

function getDriver(name = env.storage.driver) {
  const d = drivers[name];
  if (!d) throw new Error(`Unknown storage driver: ${name}`);
  return d;
}

module.exports = { getDriver, localDriver };
