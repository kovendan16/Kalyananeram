const { ContactCall, Interest, MatrimonialProfile, Notification, User } = require('../models');
const { ownersWhoSaved, connectedIds } = require('../services/relationship.service');
const { toCard, primaryPhotosFor } = require('../services/profile.service');
const { AppError } = require('../utils');
const { notify, retract } = require('../services/notification.service');

const DAILY_LIMIT = 25;

/** Send Interest (connection request). If they already sent you one, this accepts it instead. */
exports.send = async (req, res) => {
  if (req.user.status === 'restricted') throw new AppError(403, 'RESTRICTED', 'Your account is restricted and cannot send interests right now.');
  const target = await MatrimonialProfile.findOne({ profileCode: req.valid.params.code });
  const ok = target && String(target.user) !== String(req.user._id) && target.gender !== req.profile.gender && target.isPublished && target.accountActive;
  if (!ok) throw new AppError(404, 'NOT_FOUND', 'Profile not found.');

  // Mutual: they already asked you -> connect.
  const reverse = await Interest.findOne({ from: target.user, to: req.user._id });
  if (reverse?.status === 'pending' || reverse?.status === 'accepted') {
    if (reverse.status === 'pending') {
      reverse.status = 'accepted';
      reverse.respondedAt = new Date();
      await reverse.save();
      await notify(target.user, req.user._id, 'interest_accepted');
    }
    return res.json({ state: 'connected', id: String(reverse._id) });
  }

  const existing = await Interest.findOne({ from: req.user._id, to: target.user });
  if (existing?.status === 'accepted') return res.json({ state: 'connected', id: String(existing._id) });
  if (existing?.status === 'pending') return res.json({ state: 'sent', id: String(existing._id) });
  if (existing?.status === 'declined') throw new AppError(409, 'DECLINED', 'This member declined your interest earlier.');

  const today = await Interest.countDocuments({ from: req.user._id, createdAt: { $gte: new Date(Date.now() - 86400000) } });
  if (today >= DAILY_LIMIT) throw new AppError(429, 'INTEREST_LIMIT', 'You have sent many interests today. Please try again tomorrow.');

  const message = req.valid.body?.message;
  const doc = existing // a withdrawn request can be sent again
    ? Object.assign(existing, { status: 'pending', message, respondedAt: undefined })
    : new Interest({ from: req.user._id, to: target.user, message });
  await doc.save();
  await notify(target.user, req.user._id, 'interest_received');
  res.status(201).json({ state: 'sent', id: String(doc._id) });
};

async function ownInterest(id, field, userId) {
  const it = await Interest.findOne({ _id: id, [field]: userId }); // ownership in the query
  if (!it) throw new AppError(404, 'NOT_FOUND', 'Interest not found.');
  return it;
}

/** Recipient accepts or declines. Accepting shares both members' mobile numbers with each other. */
exports.respond = async (req, res) => {
  const it = await ownInterest(req.valid.params.id, 'to', req.user._id);
  if (it.status !== 'pending') throw new AppError(409, 'NOT_PENDING', 'This interest has already been answered.');
  it.status = req.valid.body.action === 'accept' ? 'accepted' : 'declined';
  it.respondedAt = new Date();
  await it.save();
  if (it.status === 'accepted') await notify(it.from, req.user._id, 'interest_accepted');
  await Notification.updateOne({ user: req.user._id, actor: it.from, type: 'interest_received', readAt: null }, { $set: { readAt: new Date() } });
  res.json({ state: it.status === 'accepted' ? 'connected' : 'declined', id: String(it._id) });
};

/** Sender withdraws a pending interest. */
exports.withdraw = async (req, res) => {
  const it = await ownInterest(req.valid.params.id, 'from', req.user._id);
  if (it.status !== 'pending') throw new AppError(409, 'NOT_PENDING', 'Only pending interests can be withdrawn.');
  it.status = 'withdrawn';
  await it.save();
  await retract(it.to, req.user._id, 'interest_received');
  res.json({ state: 'none' });
};

/** Lists: received (pending), sent (pending/declined), connections (accepted either way). */
exports.list = async (req, res) => {
  const box = req.valid.query.box;
  const me = req.user._id;
  let filter;
  if (box === 'received') filter = { to: me, status: 'pending' };
  else if (box === 'sent') filter = { from: me, status: { $in: ['pending', 'declined'] } };
  else filter = { status: 'accepted', $or: [{ from: me }, { to: me }] };
  const rows = await Interest.find(filter).sort({ updatedAt: -1 }).limit(200).lean();
  const otherId = (r) => (String(r.from) === String(me) ? r.to : r.from);
  const ids = rows.map(otherId);
  const [profiles, photos, savedMe, connected, users] = await Promise.all([
    MatrimonialProfile.find({ user: { $in: ids }, isPublished: true, accountActive: true }).lean(),
    primaryPhotosFor(ids),
    ownersWhoSaved(me, ids),
    connectedIds(me, ids),
    box === 'connections' ? User.find({ _id: { $in: ids } }).select('mobile').lean() : [],
  ]);
  const P = new Map(profiles.map((p) => [String(p.user), p]));
  const mobiles = new Map(users.map((u) => [String(u._id), u.mobile]));
  const items = rows
    .map((r) => {
      const p = P.get(String(otherId(r)));
      if (!p) return null;
      const rel = { isOwner: false, isConnected: connected.has(String(p.user)), oppositeGender: p.gender !== req.profile.gender, savedByOwner: savedMe.has(String(p.user)) };
      return {
        id: String(r._id),
        status: r.status,
        message: r.message,
        at: r.updatedAt,
        profile: toCard(p, { primaryPhoto: photos.get(String(p.user)), rel }),
        ...(box === 'connections' ? { mobile: mobiles.get(String(p.user)) } : {}), // shared only with connections
      };
    })
    .filter(Boolean);
  res.json({ items });
};

/** Badge counts for the menu. */
exports.counts = async (req, res) => {
  const [received, connections] = await Promise.all([
    Interest.countDocuments({ to: req.user._id, status: 'pending' }),
    Interest.countDocuments({ status: 'accepted', $or: [{ from: req.user._id }, { to: req.user._id }] }),
  ]);
  res.json({ received, connections });
};

/** Either member ends a connection: mobile numbers and "connections only" details stop being shared. */
exports.removeConnection = async (req, res) => {
  const it = await Interest.findOne({ _id: req.valid.params.id, status: 'accepted', $or: [{ from: req.user._id }, { to: req.user._id }] });
  if (!it) throw new AppError(404, 'NOT_FOUND', 'Connection not found.');
  it.status = 'removed';
  it.removedBy = req.user._id;
  it.removedAt = new Date();
  await it.save();
  const other = String(it.from) === String(req.user._id) ? it.to : it.from;
  await Notification.deleteMany({ type: 'interest_accepted', $or: [{ user: req.user._id, actor: other }, { user: other, actor: req.user._id }] });
  require('../services/realtime.service').push(other, { type: 'counts' }); // their Connections list changes too
  res.json({ state: 'none' });
};

/** Logs a tap on "Call" (connected members only). Repeated taps within a minute count once. */
exports.logCall = async (req, res) => {
  const target = await MatrimonialProfile.findOne({ profileCode: req.valid.params.code }).select('user contactVisibility').lean();
  if (!target) throw new AppError(404, 'NOT_FOUND', 'Profile not found.');
  const connected = target.contactVisibility === 'members' || await Interest.exists({
    status: 'accepted',
    $or: [
      { from: req.user._id, to: target.user },
      { from: target.user, to: req.user._id },
    ],
  });
  if (!connected) throw new AppError(403, 'NOT_CONNECTED', 'You can call members you are connected with.');
  const recent = await ContactCall.exists({ from: req.user._id, to: target.user, createdAt: { $gte: new Date(Date.now() - 60000) } });
  if (!recent) await ContactCall.create({ from: req.user._id, to: target.user });
  res.status(204).end();
};
