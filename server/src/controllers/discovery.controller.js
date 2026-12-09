const { MatrimonialProfile, PartnerPreference, ProfileView, Interest, Shortlist } = require('../models');
const { hiddenUserIdsFor, ownersWhoSaved, connectedIds } = require('../services/relationship.service');
const { mutualScore, mandatoryFilter, incomesAtLeast } = require('../services/matching.service');
const { toCard, primaryPhotosFor } = require('../services/profile.service');
const { dobFilterForAge, escapeRegex } = require('../utils');

const MATCH_SORT_CAP = 500;
const LIST_REL = { isOwner: false, isConnected: false }; // Phase 3: batch-resolve connections

const opposite = (g) => (g === 'male' ? 'female' : 'male');
const ciExact = (values) => values.map((v) => new RegExp(`^${escapeRegex(v)}$`, 'i'));

async function baseFilter(viewer, viewerProfile, q) {
  const hidden = await hiddenUserIdsFor(viewer._id);
  const filter = {
    isPublished: true,
    accountActive: true,
    hiddenFromDiscovery: false,
    user: { $nin: [viewer._id, ...hidden] },
    gender: opposite(viewerProfile.gender), // grooms see brides, brides see grooms - always
  };
  if (q.ageMin != null || q.ageMax != null) filter.dob = dobFilterForAge(q.ageMin, q.ageMax);
  if (q.heightMin != null || q.heightMax != null) {
    filter.heightCm = {};
    if (q.heightMin != null) filter.heightCm.$gte = q.heightMin;
    if (q.heightMax != null) filter.heightCm.$lte = q.heightMax;
  }
  if (q.religion?.length) filter.religion = { $in: q.religion };
  if (q.motherTongue?.length) filter.motherTongue = { $in: q.motherTongue };
  if (q.maritalStatus?.length) filter.maritalStatus = { $in: q.maritalStatus };
  if (q.education?.length) filter.educationLevel = { $in: q.education };
  if (q.occupation?.length) filter.occupationSector = { $in: q.occupation };
  if (q.diet?.length) filter.diet = { $in: q.diet };
  if (q.physicalStatus?.length) filter.physicalStatus = { $in: q.physicalStatus };
  if (q.smoking?.length) filter.smoking = { $in: q.smoking };
  if (q.drinking?.length) filter.drinking = { $in: q.drinking };
  if (q.minIncome) filter.monthlyIncome = { $in: incomesAtLeast(q.minIncome) };
  if (q.community?.length) filter.communityKey = { $in: q.community.map((c) => c.toLowerCase()) };
  if (q.city?.length) filter.cityKey = { $in: q.city.map((c) => c.toLowerCase()) };
  if (q.nearMe) {
    // same city as the viewer; falls back to same state when the viewer has no city
    if (viewerProfile.city) filter.cityKey = viewerProfile.city.toLowerCase();
    else if (viewerProfile.state) filter.state = { $in: ciExact([viewerProfile.state]) };
  }
  if (q.state?.length) filter.state = { $in: ciExact(q.state) };
  if (q.country?.length) filter.country = { $in: ciExact(q.country) };
  if (q.name) filter.displayName = new RegExp(escapeRegex(q.name), 'i');
  if (q.profileId) filter.profileCode = q.profileId.toUpperCase();
  // Horoscope filters only match horoscopes their owners share with all members (never "connections only" ones).
  if (q.nakshatra?.length || q.rasi?.length || q.dosham?.length) {
    filter['horoscope.visibility'] = { $ne: 'connections' };
    if (q.nakshatra?.length) filter['horoscope.nakshatra'] = { $in: q.nakshatra };
    if (q.rasi?.length) filter['horoscope.rasi'] = { $in: q.rasi };
    if (q.dosham?.length) filter['horoscope.dosham'] = { $in: q.dosham };
  }
  if (q.verifiedOnly) filter['verification.stage'] = { $in: ['details_verified', 'consent_verified'] };
  if (q.withPhoto) filter.hasPhoto = true;
  if (q.withHoroscope) {
    // a horoscope the member shares with all members: stars/rasi entered, or a birth chart uploaded
    filter['horoscope.visibility'] = { $ne: 'connections' };
    (filter.$and ||= []).push({ $or: [{ 'horoscope.rasi': { $nin: [null, ''] } }, { 'horoscope.nakshatra': { $nin: [null, ''] } }, { 'horoscope.document.key': { $nin: [null, ''] } }] });
  }
  // The viewer's "must have" preferences are hard filters (on by default; the UI can switch them off).
  if (q.mustHaves !== false && !q.profileId) { // looking up a specific Profile ID ignores must-haves
    const prefs = await PartnerPreference.findOne({ user: viewer._id }).lean();
    const and = mandatoryFilter(prefs);
    if (and.length) filter.$and = [...(filter.$and || []), ...and];
  }
  return filter;
}

/** The viewer's own relationship with each card: saved? interest sent / received / connected? (drives card buttons) */
async function viewerStates(viewerId, ids) {
  const [saved, interests] = await Promise.all([
    Shortlist.find({ user: viewerId, saved: { $in: ids } }).select('saved').lean(),
    Interest.find({ $or: [{ from: viewerId, to: { $in: ids } }, { from: { $in: ids }, to: viewerId }], status: { $in: ['pending', 'accepted', 'declined'] } }).select('from to status').lean(),
  ]);
  const savedSet = new Set(saved.map((r) => String(r.saved)));
  const state = new Map();
  for (const it of interests) {
    const mine = String(it.from) === String(viewerId);
    const other = String(mine ? it.to : it.from);
    const s = it.status === 'accepted' ? 'connected' : it.status === 'pending' ? (mine ? 'sent' : 'received') : mine ? 'declined' : null;
    if (!s) continue;
    const rank = { connected: 3, received: 2, sent: 1, declined: 0 };
    if (!state.has(other) || rank[s] > rank[state.get(other)]) state.set(other, s);
  }
  return { savedSet, state };
}

async function toCards(profiles, scored, viewerGender, viewerId) {
  const ids = profiles.map((p) => p.user);
  const [photos, savedMe, connected, mine] = await Promise.all([primaryPhotosFor(ids), ownersWhoSaved(viewerId, ids), connectedIds(viewerId, ids), viewerStates(viewerId, ids)]);
  return profiles.map((p) => ({
    ...toCard(p, { primaryPhoto: photos.get(String(p.user)), rel: { ...LIST_REL, isConnected: connected.has(String(p.user)), oppositeGender: p.gender !== viewerGender, savedByOwner: savedMe.has(String(p.user)) }, match: scored.get(String(p.user)) }),
    viewer: { saved: mine.savedSet.has(String(p.user)), interest: mine.state.get(String(p.user)) || 'none' },
  }));
}

async function scoreAll(viewer, viewerProfile, candidates) {
  const [viewerPrefs, candPrefs] = await Promise.all([
    PartnerPreference.findOne({ user: viewer._id }).lean(),
    PartnerPreference.find({ user: { $in: candidates.map((c) => c.user) } }).lean(),
  ]);
  const prefMap = new Map(candPrefs.map((p) => [String(p.user), p]));
  const scored = new Map();
  for (const c of candidates) {
    scored.set(String(c.user), mutualScore({ viewerPrefs, viewerProfile, candidate: c, candidatePrefs: prefMap.get(String(c.user)) }));
  }
  return scored;
}

async function runSearch(viewer, viewerProfile, q) {
  const filter = await baseFilter(viewer, viewerProfile, q);
  const skip = (q.page - 1) * q.limit;

  if (q.sort === 'match') {
    const candidates = await MatrimonialProfile.find(filter).sort({ lastActiveAt: -1 }).limit(MATCH_SORT_CAP).lean();
    const scored = await scoreAll(viewer, viewerProfile, candidates);
    candidates.sort(
      (a, b) =>
        scored.get(String(b.user)).matchPercent - scored.get(String(a.user)).matchPercent ||
        new Date(b.lastActiveAt) - new Date(a.lastActiveAt)
    );
    const page = candidates.slice(skip, skip + q.limit);
    return { items: await toCards(page, scored, viewerProfile.gender, viewer._id), total: candidates.length, page: q.page, limit: q.limit, hasMore: skip + q.limit < candidates.length };
  }

  const sort = q.sort === 'recent' ? { createdAt: -1 } : { lastActiveAt: -1 };
  const [page, total] = await Promise.all([
    MatrimonialProfile.find(filter).sort(sort).skip(skip).limit(q.limit).lean(),
    MatrimonialProfile.countDocuments(filter),
  ]);
  const scored = await scoreAll(viewer, viewerProfile, page);
  return { items: await toCards(page, scored, viewerProfile.gender, viewer._id), total, page: q.page, limit: q.limit, hasMore: skip + page.length < total };
}

exports.search = async (req, res) => {
  res.json(await runSearch(req.user, req.profile, req.valid.query));
};

/** Recommendations: hard-filter on the viewer's preferred age range, rank by mutual preference fit. */
exports.recommended = async (req, res) => {
  const prefs = await PartnerPreference.findOne({ user: req.user._id }).lean();
  const result = await runSearch(req.user, req.profile, {
    ageMin: prefs?.ageMin,
    ageMax: prefs?.ageMax,
    sort: 'match',
    mustHaves: true,
    page: 1,
    limit: Number(req.query.limit) > 0 ? Math.min(Number(req.query.limit), 30) : 12,
  });
  res.json(result);
};

/** Personal numbers for the dashboard strip. Only counts - never who viewed (that's a premium feature later). */
exports.stats = async (req, res) => {
  const weekAgo = new Date(Date.now() - 7 * 86400000);
  const filter = await baseFilter(req.user, req.profile, { mustHaves: true });
  const everyone = await baseFilter(req.user, req.profile, { mustHaves: false });
  const prefs = await PartnerPreference.findOne({ user: req.user._id }).select('mandatory').lean();
  const [matches, newMatchesThisWeek, viewsThisWeek, viewsTotal, withoutMustHaves] = await Promise.all([
    MatrimonialProfile.countDocuments(filter),
    MatrimonialProfile.countDocuments({ ...filter, createdAt: { $gte: weekAgo } }),
    ProfileView.countDocuments({ viewed: req.user._id, lastViewedAt: { $gte: weekAgo } }),
    ProfileView.countDocuments({ viewed: req.user._id }),
    MatrimonialProfile.countDocuments(everyone),
  ]);
  // How many profiles the viewer's own ★ must-haves are hiding - shown on the dashboard so it's never a mystery.
  res.json({ matches, newMatchesThisWeek, viewsThisWeek, viewsTotal, hiddenByMustHaves: withoutMustHaves - matches, mustHaves: prefs?.mandatory || [] });
};

/** "Similar profiles" for a profile page: same gender as that profile, close in age, same religion if possible. */
exports.similar = async (req, res) => {
  const target = await MatrimonialProfile.findOne({ profileCode: req.valid.params.code }).lean();
  if (!target || target.gender === req.profile.gender) return res.json({ items: [] });
  const filter = await baseFilter(req.user, req.profile, { mustHaves: false });
  filter.user.$nin.push(target.user);
  const born = new Date(target.dob);
  const near = { $gte: new Date(born.getTime() - 3 * 365.25 * 86400000), $lte: new Date(born.getTime() + 3 * 365.25 * 86400000) };
  let rows = await MatrimonialProfile.find({ ...filter, dob: near, ...(target.religion ? { religion: target.religion } : {}) }).sort({ lastActiveAt: -1 }).limit(4).lean();
  if (rows.length < 4) {
    const more = await MatrimonialProfile.find({ ...filter, user: { $nin: [...filter.user.$nin, ...rows.map((r) => r.user)] } }).sort({ lastActiveAt: -1 }).limit(4 - rows.length).lean();
    rows = rows.concat(more);
  }
  res.json({ items: await toCards(rows, new Map(), req.profile.gender, req.user._id) });
};

exports.recentlyJoined = async (req, res) => {
  res.json(await runSearch(req.user, req.profile, { sort: 'recent', mustHaves: false, page: 1, limit: 12 }));
};

exports.recentlyActive = async (req, res) => {
  res.json(await runSearch(req.user, req.profile, { sort: 'active', mustHaves: false, page: 1, limit: 12 }));
};
