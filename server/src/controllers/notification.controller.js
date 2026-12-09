const { Interest, MatrimonialProfile, Notification, Shortlist } = require('../models');
const { primaryPhotosFor, serializePhoto } = require('../services/profile.service');
const { ownersWhoSaved, connectedIds } = require('../services/relationship.service');

/** Notifications whose member is still visible (active, published, opposite gender). */
async function liveNotifications(req, limit) {
  const rows = await Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(limit).lean();
  const actors = rows.map((r) => r.actor);
  const profiles = await MatrimonialProfile.find({ user: { $in: actors }, isPublished: true, accountActive: true, gender: { $ne: req.profile.gender } }).lean();
  const byUser = new Map(profiles.map((p) => [String(p.user), p]));
  return rows.filter((r) => byUser.has(String(r.actor))).map((r) => ({ row: r, profile: byUser.get(String(r.actor)) }));
}

exports.list = async (req, res) => {
  const live = await liveNotifications(req, 40);
  const ids = live.map((x) => x.profile.user);
  const [photos, savedMe, connected] = await Promise.all([primaryPhotosFor(ids), ownersWhoSaved(req.user._id, ids), connectedIds(req.user._id, ids)]);
  res.json({
    unread: live.filter((x) => !x.row.readAt).length,
    items: live.map(({ row, profile: p }) => {
      const ph = photos.get(String(p.user));
      const rel = { isOwner: false, oppositeGender: true, savedByOwner: savedMe.has(String(p.user)), isConnected: connected.has(String(p.user)) };
      return {
        id: String(row._id),
        type: row.type,
        read: Boolean(row.readAt),
        at: row.createdAt,
        member: { profileCode: p.profileCode, displayName: p.displayName, gender: p.gender, photo: ph ? serializePhoto(ph, rel) : null },
      };
    }),
  });
};

const realtime = require('../services/realtime.service');

/** One-time ticket for the live stream (EventSource can't send the Authorization header). */
exports.streamTicket = async (req, res) => {
  res.json({ ticket: realtime.issueTicket(req.user, req.profile.gender) });
};
exports.stream = realtime.stream;

/** Header/menu badge numbers. */
exports.summary = async (req, res) => {
  const me = req.user._id;
  const visible = { isPublished: true, accountActive: true, gender: { $ne: req.profile.gender } };
  const [live, interestsPending, sentPending, connections, mySaves, savers] = await Promise.all([
    liveNotifications(req, 200),
    Interest.countDocuments({ to: me, status: 'pending' }),
    Interest.countDocuments({ from: me, status: 'pending' }),
    Interest.countDocuments({ status: 'accepted', $or: [{ from: me }, { to: me }] }),
    Shortlist.find({ user: me }).select('saved').lean(),
    Shortlist.find({ saved: me }).select('user').lean(),
  ]);
  const [saved, savedMe] = await Promise.all([
    MatrimonialProfile.countDocuments({ ...visible, user: { $in: mySaves.map((r) => r.saved) } }),
    MatrimonialProfile.countDocuments({ ...visible, user: { $in: savers.map((r) => r.user) } }),
  ]);
  const unread = live.filter((x) => !x.row.readAt);
  const byType = { shortlisted: 0, interest_received: 0, interest_accepted: 0 };
  for (const x of unread) byType[x.row.type] += 1;
  res.json({ unread: unread.length, byType, interestsPending, totals: { received: interestsPending, sent: sentPending, connections, saved, savedMe } });
};

/** Marks notifications read: all, or only one type (e.g. when opening "Shortlisted you"). */
exports.markRead = async (req, res) => {
  const filter = { user: req.user._id, readAt: null };
  if (req.valid.body?.type) filter.type = req.valid.body.type;
  if (req.valid.body?.id) filter._id = req.valid.body.id;
  const r = await Notification.updateMany(filter, { $set: { readAt: new Date() } });
  res.json({ updated: r.modifiedCount });
};

// ---------------- Browser push subscriptions ----------------
const env = require('../config/env');
const { PushSubscription } = require('../models');

exports.pushKey = (_req, res) => res.json({ publicKey: env.push.publicKey || null });

/** Saves (or moves to this member) the browser's push subscription. */
exports.pushSubscribe = async (req, res) => {
  const { endpoint, keys } = req.valid.body;
  await PushSubscription.updateOne({ endpoint }, { $set: { user: req.user._id, keys, userAgent: String(req.get('user-agent') || '').slice(0, 300) } }, { upsert: true });
  res.status(201).json({ subscribed: true });
};

exports.pushUnsubscribe = async (req, res) => {
  await PushSubscription.deleteOne({ endpoint: req.valid.body.endpoint, user: req.user._id });
  res.json({ subscribed: false });
};
