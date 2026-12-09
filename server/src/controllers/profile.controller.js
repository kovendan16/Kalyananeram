const { User, MatrimonialProfile, PartnerPreference, ProfilePhoto, ProfileView } = require('../models');
const profileService = require('../services/profile.service');
const { getRelationship } = require('../services/relationship.service');
const { mutualScore } = require('../services/matching.service');
const { AppError, ageFromDob } = require('../utils');

async function myProfile(userId) {
  const profile = await MatrimonialProfile.findOne({ user: userId });
  if (!profile) throw new AppError(404, 'PROFILE_NOT_FOUND', 'Profile not found.');
  return profile;
}

/** Owner view: everything the owner entered, plus wizard state. */
async function ownerPayload(profile) {
  const [prefs, photos] = await Promise.all([
    PartnerPreference.findOne({ user: profile.user }),
    ProfilePhoto.find({ user: profile.user }).sort({ order: 1, createdAt: 1 }),
  ]);
  const rel = { isOwner: true, isConnected: true };
  const obj = profile.toObject();
  delete obj.__v;
  delete obj.communityKey;
  delete obj.cityKey;
  delete obj.horoscope;
  const r = profile.verification?.request;
  // admin note/history stay private; the member sees their own request back
  obj.verification = { stage: profile.verification?.stage || 'none', checks: profile.verification?.checks || {}, request: r?.requestedAt ? { requestedAt: r.requestedAt, managedBy: r.managedBy, candidateMobile: r.candidateMobile, bestTime: r.bestTime, message: r.message } : null };
  return {
    profile: { ...obj, age: ageFromDob(profile.dob), user: undefined, horoscope: profileService.serializeHoroscope(profile, rel) },
    preferences: prefs ? prefs.toObject() : null,
    photos: photos.map((p) => profileService.serializePhoto(p, rel)),
  };
}

/** Member asks the team to verify, giving the bride/groom's own number for the consent call. */
exports.requestVerification = async (req, res) => {
  const profile = await MatrimonialProfile.findOne({ user: req.user._id });
  if (!profile) throw new AppError(404, 'Create your profile first.', 'NO_PROFILE');
  profile.verification = profile.verification || {};
  profile.verification.request = { ...req.valid.body, requestedAt: new Date() };
  if (profile.verification.stage === 'consent_verified' && profile.verification.checks) profile.verification.reviewNeeded = true;
  await profile.save();
  res.json(await ownerPayload(profile));
};

exports.getMine = async (req, res) => {
  res.json(await ownerPayload(await myProfile(req.user._id)));
};

exports.updatePersonal = async (req, res) => {
  const profile = await myProfile(req.user._id);
  profile.set(req.valid.body); // dob/gender are not part of the schema'd input, so they stay locked
  if (profile.verification?.stage && profile.verification.stage !== 'none') profile.verification.reviewNeeded = true;
  await profileService.refreshCompletion(profile);
  await User.updateOne({ _id: req.user._id }, { $set: { maritalStatus: profile.maritalStatus } });
  res.json(await ownerPayload(profile));
};

exports.updateFamily = async (req, res) => {
  const profile = await myProfile(req.user._id);
  const fam = { ...req.valid.body };
  if (fam.hasSiblings === false) fam.siblings = [];
  if (Array.isArray(fam.siblings)) {
    // Keep the summary counts in step with the detailed list.
    const count = (rel, married) => fam.siblings.filter((x) => x.relation === rel && (!married || x.status === 'married')).length;
    fam.brothers = count('brother');
    fam.brothersMarried = count('brother', true);
    fam.sisters = count('sister');
    fam.sistersMarried = count('sister', true);
    if (fam.hasSiblings === undefined) fam.hasSiblings = fam.siblings.length > 0;
  }
  profile.family = fam;
  await profileService.refreshCompletion(profile);
  res.json(await ownerPayload(profile));
};

exports.updatePreferences = async (req, res) => {
  const profile = await myProfile(req.user._id);
  await PartnerPreference.findOneAndUpdate(
    { user: req.user._id },
    { $set: { ...req.valid.body, user: req.user._id } },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  );
  await profileService.refreshCompletion(profile);
  res.json(await ownerPayload(profile));
};

exports.updateVisibility = async (req, res) => {
  const profile = await myProfile(req.user._id);
  const { hiddenFromDiscovery, showInPublicShowcase, contactVisibility } = req.valid.body;
  if (hiddenFromDiscovery !== undefined) profile.hiddenFromDiscovery = hiddenFromDiscovery;
  if (showInPublicShowcase !== undefined) profile.showInPublicShowcase = showInPublicShowcase;
  if (contactVisibility !== undefined) profile.contactVisibility = contactVisibility;
  await profile.save();
  res.json({ hiddenFromDiscovery: profile.hiddenFromDiscovery, showInPublicShowcase: profile.showInPublicShowcase, contactVisibility: profile.contactVisibility || 'connections' });
};

/** Public profile view (for other members). Returns 404 rather than 403 to avoid confirming existence. */
exports.getByCode = async (req, res) => {
  const profile = await MatrimonialProfile.findOne({ profileCode: req.valid.params.code });
  if (!profile) throw new AppError(404, 'NOT_FOUND', 'Profile not found.');
  const rel = await getRelationship(req.user._id, profile.user);
  const viewerGender = (req.profile || (await MatrimonialProfile.findOne({ user: req.user._id }).select('gender')))?.gender;
  rel.oppositeGender = Boolean(viewerGender) && viewerGender !== profile.gender;
  if (!rel.isOwner) {
    if (!rel.oppositeGender) throw new AppError(404, 'NOT_FOUND', 'Profile not found.'); // brides see grooms, grooms see brides
    const visible = profile.isPublished && profile.accountActive && !rel.isBlocked && (!profile.hiddenFromDiscovery || rel.isConnected);
    if (!visible) throw new AppError(404, 'NOT_FOUND', 'Profile not found.');
  }

  const [photos, prefs, viewerPrefs] = await Promise.all([
    ProfilePhoto.find({ user: profile.user, moderationStatus: 'active' }).sort({ order: 1, createdAt: 1 }),
    PartnerPreference.findOne({ user: profile.user }),
    PartnerPreference.findOne({ user: req.user._id }),
  ]);

  let match;
  if (!rel.isOwner) {
    const viewerProfile = req.profile || (await MatrimonialProfile.findOne({ user: req.user._id }));
    match = mutualScore({ viewerPrefs, viewerProfile, candidate: profile, candidatePrefs: prefs });
    await ProfileView.updateOne(
      { viewer: req.user._id, viewed: profile.user },
      { $inc: { count: 1 }, $set: { lastViewedAt: new Date() } },
      { upsert: true }
    );
  }

  res.json({
    profile: profileService.toPublicProfile(profile, { photos, rel, preferences: prefs, match }),
    relationship: { isOwner: rel.isOwner, isConnected: rel.isConnected, saved: rel.viewerSaved, interest: rel.interest || { state: 'none' } },
    // Mobile number: shared with connected members, or with every member who can see the profile if its owner chose that.
    contact:
      !rel.isOwner && (rel.isConnected || profile.contactVisibility === 'members')
        ? await User.findById(profile.user).select('mobile fullName').lean().then((u) => ({ mobile: u.mobile, name: u.fullName, sharedWithAll: !rel.isConnected }))
        : null,
    contactVisibility: profile.contactVisibility || 'connections',
  });
};

/**
 * Public landing-page showcase. Only members who opted in (showInPublicShowcase) appear, and only with
 * first name + initial, age, city and occupation. Guests never receive member photos - the client shows
 * the default picture. No profile code, so anonymous visitors cannot open or enumerate full profiles.
 */
exports.publicShowcase = async (_req, res) => {
  const profiles = await MatrimonialProfile.find({
    isPublished: true,
    accountActive: true,
    hiddenFromDiscovery: false,
    showInPublicShowcase: true,
  })
    .sort({ createdAt: -1 })
    .limit(8)
    .lean();
  res.set('Cache-Control', 'public, max-age=300');
  res.json({
    items: profiles.map((p) => {
      const [first, ...rest] = (p.displayName || '').split(/\s+/);
      return {
        key: String(p._id), // opaque; signed-in members resolve it via /showcase/:key
        name: rest.length ? `${first} ${rest[rest.length - 1][0]}` : first,
        age: ageFromDob(p.dob),
        gender: p.gender,
        city: p.city,
        education: p.educationDetail,
        occupation: p.occupation,
        identityVerified: Boolean(p.badges?.identity),
        contactVerified: Boolean(p.badges?.email && p.badges?.mobile),
        verificationStage: p.verification?.stage || 'none',
        photo: null,
      };
    }),
  });
};

/** Signed-in members turn a home-page showcase key into a profile ID (IDs are never shown publicly). */
exports.resolveShowcase = async (req, res) => {
  const notFound = new AppError(404, 'NOT_FOUND', 'Profile not available.');
  if (!/^[a-f0-9]{24}$/.test(req.params.key)) throw notFound;
  const p = await MatrimonialProfile.findOne(
    { _id: req.params.key, isPublished: true, accountActive: true, hiddenFromDiscovery: false, showInPublicShowcase: true },
    { profileCode: 1, gender: 1, user: 1 }
  ).lean();
  if (!p || p.gender === req.user.gender || String(p.user) === String(req.user._id)) throw notFound;
  res.json({ code: p.profileCode });
};

// ---------------- Horoscope ----------------

exports.updateHoroscope = async (req, res) => {
  const profile = await myProfile(req.user._id);
  const { chart, ...rest } = req.valid.body;
  const doc = profile.horoscope?.document?.key ? profile.horoscope.document.toObject?.() || profile.horoscope.document : undefined;
  profile.horoscope = { ...rest, chart: new Map(Object.entries(chart || {})), ...(doc ? { document: doc } : {}) };
  await profileService.refreshCompletion(profile);
  res.json(await ownerPayload(profile));
};

const fs = require('fs');
const { getDriver, localDriver } = require('../services/storage');
const { processImage } = require('./photo.controller');

/** Upload the jathagam document: an image (re-encoded, metadata stripped) or a PDF. Replaces any previous one. */
exports.uploadHoroscopeDocument = async (req, res) => {
  const profile = await myProfile(req.user._id);
  const file = req.file;
  if (!file) throw new AppError(400, 'UPLOAD_INVALID', 'Please choose a file to upload.');
  const isPdf = file.buffer.subarray(0, 5).toString('latin1') === '%PDF-';
  let data;
  let kind;
  if (isPdf) {
    data = file.buffer;
    kind = 'pdf';
  } else {
    data = (await processImage(file, { minSize: 200 })).data;
    kind = 'image';
  }
  const driver = getDriver();
  const { key } = await driver.save(data, { ext: isPdf ? 'pdf' : 'webp', folder: 'horoscope' });
  const old = profile.horoscope?.document?.key ? { driver: profile.horoscope.document.driver, key: profile.horoscope.document.key } : null;
  if (!profile.horoscope) profile.horoscope = {};
  profile.horoscope.document = { driver: driver.name, key, kind, uploadedAt: new Date() };
  await profileService.refreshCompletion(profile);
  if (old) await getDriver(old.driver).remove(old.key).catch(() => {});
  res.status(201).json(await ownerPayload(profile));
};

exports.deleteHoroscopeDocument = async (req, res) => {
  const profile = await myProfile(req.user._id);
  const d = profile.horoscope?.document;
  if (d?.key) {
    await getDriver(d.driver).remove(d.key).catch(() => {});
    profile.horoscope.document = undefined;
    await profileService.refreshCompletion(profile);
  }
  res.json(await ownerPayload(profile));
};

/** Streams a locally stored horoscope document; access is authorised by the signed URL. */
exports.serveHoroscopeDocument = async (req, res) => {
  const { id } = req.valid.params;
  if (!localDriver.verifySignature(id, req.query.exp, req.query.sig, 'horoscope-doc')) throw new AppError(403, 'MEDIA_FORBIDDEN', 'This link has expired.');
  const profile = await MatrimonialProfile.findById(id).select('horoscope.document');
  const d = profile?.horoscope?.document;
  if (!d?.key || d.driver !== 'local') throw new AppError(404, 'NOT_FOUND', 'Not found.');
  const file = localDriver.filePath(d.key);
  if (!fs.existsSync(file)) throw new AppError(404, 'NOT_FOUND', 'Not found.');
  res.set({
    'Content-Type': d.kind === 'pdf' ? 'application/pdf' : 'image/webp',
    // ?dl=1 → download with a friendly file name (the signature covers id + expiry only)
    'Content-Disposition': req.query.dl === '1' ? `attachment; filename="horoscope.${d.kind === 'pdf' ? 'pdf' : 'webp'}"` : 'inline',
    'Cache-Control': 'private, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
  });
  fs.createReadStream(file).pipe(res);
};
