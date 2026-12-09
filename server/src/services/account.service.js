const { MatrimonialProfile, PartnerPreference, ProfilePhoto, ProfileView, OtpCode, Shortlist, Interest, Notification, ContactCall } = require('../models');
const { getDriver } = require('./storage');
const tokens = require('./token.service');
const { syncAccountState } = require('./profile.service');

/**
 * Deletes a member's data: profile, preferences, photos (including stored files) and views are removed,
 * PII on the user record is scrubbed so the email/mobile can be reused, and sessions are revoked.
 * The bare user record (status "deleted") remains so moderation history and audit logs stay intact.
 */
async function purgeAccount(user, reason) {
  const prof = await MatrimonialProfile.findOne({ user: user._id }).select('horoscope.document');
  if (prof?.horoscope?.document?.key) await getDriver(prof.horoscope.document.driver).remove(prof.horoscope.document.key).catch(() => {});
  const photos = await ProfilePhoto.find({ user: user._id });
  await Promise.all(photos.map((p) => getDriver(p.storage.driver).remove(p.storage.key).catch(() => {})));
  await Promise.all([
    ProfilePhoto.deleteMany({ user: user._id }),
    MatrimonialProfile.deleteMany({ user: user._id }),
    PartnerPreference.deleteMany({ user: user._id }),
    ProfileView.deleteMany({ $or: [{ viewer: user._id }, { viewed: user._id }] }),
    OtpCode.deleteMany({ user: user._id }),
    Shortlist.deleteMany({ $or: [{ user: user._id }, { saved: user._id }] }),
    Interest.deleteMany({ $or: [{ from: user._id }, { to: user._id }] }),
    Notification.deleteMany({ $or: [{ user: user._id }, { actor: user._id }] }),
    ContactCall.deleteMany({ $or: [{ from: user._id }, { to: user._id }] }),
  ]);
  const id = String(user._id);
  user.set({
    status: 'deleted',
    deletedAt: new Date(),
    fullName: 'Deleted member',
    email: `deleted-${id}@deleted.invalid`,
    mobile: `deleted-${id}`,
    community: undefined,
    religion: undefined,
    location: undefined,
    statusReason: reason,
  });
  await user.save();
  await tokens.revokeAllSessions(user._id, 'deleted');
}

/** Applies a status change and keeps discovery + sessions consistent with it. */
async function setStatus(user, status, { reason, until } = {}) {
  user.status = status;
  user.statusReason = reason;
  user.statusUntil = until;
  await user.save();
  await syncAccountState(user);
  if (['suspended', 'banned'].includes(status)) await tokens.revokeAllSessions(user._id, `admin_${status}`);
}

module.exports = { purgeAccount, setStatus };
