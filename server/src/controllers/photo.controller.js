const fs = require('fs');
const sharp = require('sharp');
const env = require('../config/env');
const { MatrimonialProfile, ProfilePhoto } = require('../models');
const { getDriver, localDriver } = require('../services/storage');
const profileService = require('../services/profile.service');
const { AppError, sha256 } = require('../utils');

const OWNER = { isOwner: true, isConnected: true };

/** Checks real file signatures - the client-supplied mimetype is not trusted. */
function sniffImage(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  return null;
}

/**
 * Re-encodes the upload: applies EXIF rotation, then strips ALL metadata (GPS location, device info),
 * caps dimensions and converts to WebP. The original bytes are never stored.
 */
async function processImage(file, { minSize = 200 } = {}) {
  if (!file) throw new AppError(400, 'UPLOAD_INVALID', 'Please choose a photo to upload.');
  if (!sniffImage(file.buffer)) throw new AppError(400, 'UPLOAD_INVALID', 'Only JPEG, PNG or WebP photos are allowed.');
  try {
    const { data, info } = await sharp(file.buffer, { limitInputPixels: 50_000_000 })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    if (info.width < minSize || info.height < minSize) throw new AppError(400, 'UPLOAD_INVALID', `Image is too small (minimum ${minSize}×${minSize} pixels).`);
    return { data, width: info.width, height: info.height, bytes: info.size };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(400, 'UPLOAD_INVALID', 'This file could not be read as an image.');
  }
}

async function ownedPhoto(userId, id) {
  const photo = await ProfilePhoto.findOne({ _id: id, user: userId }); // ownership enforced in the query
  if (!photo) throw new AppError(404, 'NOT_FOUND', 'Photo not found.');
  return photo;
}

async function listPayload(userId) {
  const photos = await ProfilePhoto.find({ user: userId }).sort({ order: 1, createdAt: 1 });
  return { photos: photos.map((p) => profileService.serializePhoto(p, OWNER)) };
}

async function refresh(userId) {
  const profile = await MatrimonialProfile.findOne({ user: userId });
  if (!profile) return;
  if (profile.verification?.stage && profile.verification.stage !== 'none') profile.verification.reviewNeeded = true; // photos changed after verification
  await profileService.refreshCompletion(profile);
}

exports.list = async (req, res) => {
  res.json(await listPayload(req.user._id));
};

exports.upload = async (req, res) => {
  const count = await ProfilePhoto.countDocuments({ user: req.user._id });
  if (count >= env.media.maxPhotosPerUser) {
    throw new AppError(400, 'PHOTO_LIMIT', `You can upload up to ${env.media.maxPhotosPerUser} photos.`);
  }
  const img = await processImage(req.file);
  const driver = getDriver();
  const { key } = await driver.save(img.data);
  await ProfilePhoto.create({
    user: req.user._id,
    storage: { driver: driver.name, key },
    width: img.width,
    height: img.height,
    bytes: img.bytes,
    contentHash: sha256(img.data),
    visibility: req.valid.body.visibility,
    isPrimary: count === 0,
    order: count,
  });
  await refresh(req.user._id);
  res.status(201).json(await listPayload(req.user._id));
};

exports.replace = async (req, res) => {
  const photo = await ownedPhoto(req.user._id, req.valid.params.id);
  const img = await processImage(req.file);
  const driver = getDriver();
  const { key } = await driver.save(img.data);
  const old = { ...photo.storage.toObject() };
  photo.set({ storage: { driver: driver.name, key }, width: img.width, height: img.height, bytes: img.bytes, contentHash: sha256(img.data) });
  await photo.save();
  await getDriver(old.driver).remove(old.key).catch(() => {});
  res.json(await listPayload(req.user._id));
};

exports.update = async (req, res) => {
  const photo = await ownedPhoto(req.user._id, req.valid.params.id);
  const { visibility, isPrimary } = req.valid.body;
  if (visibility) photo.visibility = visibility;
  if (isPrimary) {
    await ProfilePhoto.updateMany({ user: req.user._id, _id: { $ne: photo._id } }, { $set: { isPrimary: false } });
    photo.isPrimary = true;
  }
  await photo.save();
  res.json(await listPayload(req.user._id));
};

exports.reorder = async (req, res) => {
  const { ids } = req.valid.body;
  const owned = await ProfilePhoto.countDocuments({ user: req.user._id, _id: { $in: ids } });
  if (owned !== ids.length) throw new AppError(404, 'NOT_FOUND', 'Photo not found.');
  await Promise.all(ids.map((id, i) => ProfilePhoto.updateOne({ _id: id, user: req.user._id }, { $set: { order: i } })));
  res.json(await listPayload(req.user._id));
};

exports.remove = async (req, res) => {
  const photo = await ownedPhoto(req.user._id, req.valid.params.id);
  await photo.deleteOne();
  await getDriver(photo.storage.driver).remove(photo.storage.key).catch(() => {});
  if (photo.isPrimary) {
    const next = await ProfilePhoto.findOne({ user: req.user._id }).sort({ order: 1, createdAt: 1 });
    if (next) await ProfilePhoto.updateOne({ _id: next._id }, { $set: { isPrimary: true } });
  }
  await refresh(req.user._id);
  res.json(await listPayload(req.user._id));
};

/** Streams a locally-stored photo. Access is authorised by the HMAC-signed URL minted for permitted viewers. */
exports.serveLocal = async (req, res) => {
  const { id } = req.valid.params;
  if (!localDriver.verifySignature(id, req.query.exp, req.query.sig)) {
    throw new AppError(403, 'MEDIA_FORBIDDEN', 'This link has expired.');
  }
  const photo = await ProfilePhoto.findById(id);
  if (!photo || photo.storage.driver !== 'local') throw new AppError(404, 'NOT_FOUND', 'Not found.');
  const filePath = localDriver.filePath(photo.storage.key);
  if (!fs.existsSync(filePath)) throw new AppError(404, 'NOT_FOUND', 'Not found.');
  res.set({
    'Content-Type': 'image/webp',
    'Cache-Control': 'private, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-site',
  });
  fs.createReadStream(filePath).pipe(res);
};

exports.processImage = processImage;
