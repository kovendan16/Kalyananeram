const { MatrimonialProfile, Shortlist } = require('../models');
const { ownersWhoSaved } = require('../services/relationship.service');
const { toCard, primaryPhotosFor } = require('../services/profile.service');
const { AppError } = require('../utils');
const { notify, retract } = require('../services/notification.service');

async function savableProfile(req) {
  const profile = await MatrimonialProfile.findOne({ profileCode: req.valid.params.code });
  const ok = profile && String(profile.user) !== String(req.user._id) && profile.gender !== req.profile.gender && profile.isPublished && profile.accountActive;
  if (!ok) throw new AppError(404, 'NOT_FOUND', 'Profile not found.');
  return profile;
}

/** ♡ Save a profile. Idempotent. Saving someone also lets them see your "Saved profiles only" photos. */
exports.save = async (req, res) => {
  const profile = await savableProfile(req);
  const r = await Shortlist.updateOne({ user: req.user._id, saved: profile.user }, { $setOnInsert: { user: req.user._id, saved: profile.user } }, { upsert: true });
  if (r.upsertedCount) await notify(profile.user, req.user._id, 'shortlisted'); // only on a new save
  res.json({ saved: true });
};

exports.unsave = async (req, res) => {
  const profile = await MatrimonialProfile.findOne({ profileCode: req.valid.params.code }).select('user');
  if (profile) {
    await Shortlist.deleteOne({ user: req.user._id, saved: profile.user });
    await retract(profile.user, req.user._id, 'shortlisted');
  }
  res.json({ saved: false });
};

/** The viewer's saved profiles, newest first (only those still active and published). */
exports.list = async (req, res) => {
  const rows = await Shortlist.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(200).lean();
  const ids = rows.map((r) => r.saved);
  const profiles = await MatrimonialProfile.find({ user: { $in: ids }, isPublished: true, accountActive: true }).lean();
  const byUser = new Map(profiles.map((p) => [String(p.user), p]));
  const [photos, savedMe] = await Promise.all([primaryPhotosFor(ids), ownersWhoSaved(req.user._id, ids)]);
  const items = rows
    .map((r) => byUser.get(String(r.saved)))
    .filter(Boolean)
    .map((p) =>
      toCard(p, {
        primaryPhoto: photos.get(String(p.user)),
        rel: { isOwner: false, isConnected: false, oppositeGender: p.gender !== req.profile.gender, savedByOwner: savedMe.has(String(p.user)) },
      })
    );
  res.json({ items });
};

/** Members who shortlisted the viewer (newest first), so a "Shortlisted you" notification leads somewhere. */
exports.savedMe = async (req, res) => {
  const rows = await Shortlist.find({ saved: req.user._id }).sort({ createdAt: -1 }).limit(200).lean();
  const ids = rows.map((r) => r.user);
  const profiles = await MatrimonialProfile.find({ user: { $in: ids }, isPublished: true, accountActive: true, gender: { $ne: req.profile.gender } }).lean();
  const byUser = new Map(profiles.map((p) => [String(p.user), p]));
  const photos = await primaryPhotosFor(ids);
  const items = rows
    .map((r) => byUser.get(String(r.user)))
    .filter(Boolean)
    .map((p) => toCard(p, { primaryPhoto: photos.get(String(p.user)), rel: { isOwner: false, isConnected: false, oppositeGender: true, savedByOwner: true } }));
  res.json({ items });
};
