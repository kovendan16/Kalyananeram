/**
 * Single source of truth for "what is the relationship between viewer and owner?".
 * Every access decision about photos, contact info and messaging routes through here.
 *
 *   isOwner        viewer is the owner
 *   isConnected    accepted interest (Phase 3) - owner counts as connected to themself
 *   savedByOwner   the OWNER saved the VIEWER's profile (unlocks "Saved profiles only" photos)
 *   viewerSaved    the viewer saved the owner's profile (drives the ♡ Save button)
 */
const { Shortlist, Interest } = require('../models');

async function getRelationship(viewerId, ownerId) {
  const isOwner = String(viewerId) === String(ownerId);
  if (isOwner) return { isOwner, isConnected: true, isBlocked: false, savedByOwner: true, viewerSaved: false };
  const [savedByOwner, viewerSaved, sent, received] = await Promise.all([
    Shortlist.exists({ user: ownerId, saved: viewerId }),
    Shortlist.exists({ user: viewerId, saved: ownerId }),
    Interest.findOne({ from: viewerId, to: ownerId }).lean(),
    Interest.findOne({ from: ownerId, to: viewerId }).lean(),
  ]);
  const isConnected = sent?.status === 'accepted' || received?.status === 'accepted';
  // What the viewer can do next with this member (drives the Send Interest / Accept / Call buttons)
  let interest = { state: 'none' };
  if (isConnected) interest = { state: 'connected', id: String((sent?.status === 'accepted' ? sent : received)._id) };
  else if (received?.status === 'pending') interest = { state: 'received', id: String(received._id) };
  else if (sent?.status === 'pending') interest = { state: 'sent', id: String(sent._id) };
  else if (sent?.status === 'declined') interest = { state: 'declined' };
  return { isOwner, isConnected, isBlocked: false, savedByOwner: Boolean(savedByOwner), viewerSaved: Boolean(viewerSaved), interest };
}

/** Batch version for lists: Set of owner ids (strings) that have saved the viewer. */
async function ownersWhoSaved(viewerId, ownerIds) {
  if (!ownerIds.length) return new Set();
  const rows = await Shortlist.find({ user: { $in: ownerIds }, saved: viewerId }).select('user').lean();
  return new Set(rows.map((r) => String(r.user)));
}

/** Batch: Set of user ids (strings) connected to the viewer (accepted interest either way). */
async function connectedIds(viewerId, ids) {
  if (!ids.length) return new Set();
  const rows = await Interest.find({
    status: 'accepted',
    $or: [
      { from: viewerId, to: { $in: ids } },
      { to: viewerId, from: { $in: ids } },
    ],
  })
    .select('from to')
    .lean();
  return new Set(rows.map((r) => (String(r.from) === String(viewerId) ? String(r.to) : String(r.from))));
}

/** Users the viewer must never see in discovery (blocked either direction). Phase 3 fills this in. */
async function hiddenUserIdsFor(_viewerId) {
  return [];
}

module.exports = { getRelationship, ownersWhoSaved, connectedIds, hiddenUserIdsFor };
