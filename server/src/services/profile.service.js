const { MatrimonialProfile, PartnerPreference, ProfilePhoto } = require('../models');
const { getDriver } = require('./storage');
const { ageFromDob } = require('../utils');

const PERSONAL_REQUIRED = [
  'displayName', 'heightCm', 'maritalStatus', 'motherTongue', 'religion', 'educationLevel',
  'occupationSector', 'occupation', 'city', 'country',
];
const PERSONAL_OPTIONAL = ['community', 'diet', 'educationDetail', 'about', 'state'];
const FAMILY_FIELDS = ['fatherOccupation', 'motherOccupation', 'familyType', 'familyStatus', 'familyLocation', 'aboutFamily'];

const isFilled = (v) => v !== undefined && v !== null && v !== '';

/** Recomputes completedSteps / completeness / isPublished. Publishing needs personal + family + preferences. */
async function refreshCompletion(profile) {
  const wasPublished = Boolean(profile.isPublished);
  const [hasPrefs, photoCount] = await Promise.all([
    PartnerPreference.exists({ user: profile.user }),
    ProfilePhoto.countDocuments({ user: profile.user, moderationStatus: 'active' }),
  ]);
  const steps = [];
  if (PERSONAL_REQUIRED.every((k) => isFilled(profile[k]))) steps.push('personal');
  if (isFilled(profile.family?.familyType)) steps.push('family');
  if (hasPrefs) steps.push('preferences');
  if (photoCount > 0) steps.push('photos');
  const h = profile.horoscope;
  if (h && (h.rasi || h.nakshatra || h.document?.key || (h.chart && h.chart.size))) steps.push('horoscope'); // optional step

  const personalPts = (PERSONAL_REQUIRED.filter((k) => isFilled(profile[k])).length / PERSONAL_REQUIRED.length) * 40;
  const optionalPts = (PERSONAL_OPTIONAL.filter((k) => isFilled(profile[k])).length / PERSONAL_OPTIONAL.length) * 10;
  const familyPts = (FAMILY_FIELDS.filter((k) => isFilled(profile.family?.[k])).length / FAMILY_FIELDS.length) * 15;
  const prefPts = hasPrefs ? 15 : 0;
  const photoPts = Math.min(photoCount, 3) * (20 / 3);

  profile.completedSteps = steps;
  profile.completeness = Math.round(personalPts + optionalPts + familyPts + prefPts + photoPts);
  profile.isPublished = ['personal', 'family', 'preferences'].every((s) => steps.includes(s));
  profile.hasPhoto = photoCount > 0;
  await profile.save();
  // First time live: a real-time "new profile" pop-up for online members of the opposite gender.
  if (!wasPublished && profile.isPublished) require('./notification.service').announceNewProfile(profile);
  return profile;
}

/** Keeps the denormalised discovery flags in sync with the account. Call whenever User.status changes. */
async function syncAccountState(user) {
  await MatrimonialProfile.updateOne(
    { user: user._id },
    {
      $set: {
        accountActive: user.status === 'active',
        'badges.email': Boolean(user.emailVerifiedAt),
        'badges.mobile': Boolean(user.mobileVerifiedAt),
      },
    }
  );
}

// ---------- Serialisation (the ONLY way profile data leaves the API) ----------

/**
 * Who may see a photo:
 *  - "members"     → members of the opposite gender (a groom's photos are seen by brides, and vice versa),
 *                    plus accepted connections. Same-gender members see the default picture.
 *  - "connections" → accepted connections only (Phase 3).
 * `rel.oppositeGender` must be set explicitly by the caller; when unknown, the photo stays hidden.
 */
function canViewPhoto(photo, rel) {
  if (rel.isOwner) return true;
  if (photo.moderationStatus !== 'active') return false;
  if (rel.isConnected) return true;
  if (rel.oppositeGender !== true) return false; // same-gender members never see photos
  if (photo.visibility === 'members') return true;
  if (photo.visibility === 'shortlisted') return rel.savedByOwner === true;
  return false;
}

function serializePhoto(photo, rel) {
  const base = { id: photo._id, isPrimary: photo.isPrimary, visibility: photo.visibility };
  if (!canViewPhoto(photo, rel)) {
    // lockReason lets the UI say "visible after connecting" only when connecting would actually unlock it
    const reason = !rel.oppositeGender ? 'restricted' : photo.visibility === 'shortlisted' ? 'shortlisted' : 'connections';
    return { ...base, locked: true, lockReason: reason };
  }
  return { ...base, locked: false, url: getDriver(photo.storage.driver).signedUrl(photo), width: photo.width, height: photo.height };
}

function activityLabel(date) {
  if (!date) return null;
  const days = (Date.now() - new Date(date).getTime()) / 86400000;
  if (days < 1) return 'Active today';
  if (days < 7) return 'Active this week';
  if (days < 30) return 'Active this month';
  return 'Active over a month ago';
}

/** Compact card for lists. Contains no contact details or exact timestamps of activity. */
function toCard(profile, { primaryPhoto, rel, match } = {}) {
  return {
    profileCode: profile.profileCode,
    displayName: profile.displayName,
    age: ageFromDob(profile.dob),
    gender: profile.gender,
    heightCm: profile.heightCm,
    maritalStatus: profile.maritalStatus,
    religion: profile.religion,
    community: profile.community,
    motherTongue: profile.motherTongue,
    educationLevel: profile.educationLevel,
    educationDetail: profile.educationDetail,
    occupation: profile.occupation,
    occupationSector: profile.occupationSector,
    city: profile.city,
    state: profile.state,
    country: profile.country,
    badges: profile.badges,
    verificationStage: profile.verification?.stage || 'none',
    activity: activityLabel(profile.lastActiveAt),
    joinedAt: profile.createdAt,
    photo: primaryPhoto ? serializePhoto(primaryPhoto, rel) : null,
    ...(match || {}),
  };
}

/** Full profile for the detail page. Still never includes email, mobile, dob or internal ids. */
function toPublicProfile(profile, { photos, rel, preferences, match }) {
  const horoscope = serializeHoroscope(profile, rel);
  // Exact birth date: owner, connections, or whoever the member already shares their horoscope with.
  const dobVisible = rel.isOwner || rel.isConnected || Boolean(horoscope && !horoscope.locked);
  return {
    ...toCard(profile, { primaryPhoto: photos.find((p) => p.isPrimary), rel, match }),
    profileCreatedBy: profile.profileCreatedBy,
    hasChildren: profile.hasChildren,
    subCommunity: profile.subCommunity,
    diet: profile.diet,
    monthlyIncome: profile.monthlyIncome,
    physicalStatus: profile.physicalStatus || 'normal',
    disabilityDetails: profile.disabilityDetails,
    smoking: profile.smoking,
    drinking: profile.drinking,
    about: profile.about,
    birthPlace: profile.birthPlace,
    family: profile.family,
    photos: photos.map((p) => serializePhoto(p, rel)),
    horoscope,
    dateOfBirth: dobVisible && profile.dob ? new Date(profile.dob).toISOString().slice(0, 10) : undefined,
    dobLocked: !dobVisible,
    preferences: preferences
      ? {
          ageMin: preferences.ageMin,
          ageMax: preferences.ageMax,
          heightMinCm: preferences.heightMinCm,
          heightMaxCm: preferences.heightMaxCm,
          maritalStatuses: preferences.maritalStatuses,
          religions: preferences.religions,
          communities: preferences.communities,
          motherTongues: preferences.motherTongues,
          educationLevels: preferences.educationLevels,
          occupationSectors: preferences.occupationSectors,
          countries: preferences.countries,
          states: preferences.states,
          cities: preferences.cities,
          diets: preferences.diets,
          physicalStatuses: preferences.physicalStatuses,
          smoking: preferences.smoking,
          drinking: preferences.drinking,
          minMonthlyIncome: preferences.minMonthlyIncome,
          mandatory: preferences.mandatory,
          otherPreferences: preferences.otherPreferences,
        }
      : null,
  };
}

/** Horoscope is shown to the owner, connections, and (when set to "members") the opposite gender. */
function canSeeHoroscope(profile, rel) {
  const h = profile.horoscope;
  if (!h) return false;
  if (rel.isOwner || rel.isConnected) return true;
  return rel.oppositeGender === true && (h.visibility || 'members') === 'members';
}

function serializeHoroscope(profile, rel) {
  const h = profile.horoscope;
  const has = h && (h.rasi || h.nakshatra || h.lagnam || h.timeOfBirth || h.dosham || h.document?.key || (h.chart && Object.keys(h.chart instanceof Map ? Object.fromEntries(h.chart) : h.chart).length));
  if (!has) return null;
  if (!canSeeHoroscope(profile, rel)) return { locked: true };
  const chart = h.chart instanceof Map ? Object.fromEntries(h.chart) : h.chart || {};
  const doc = h.document?.key
    ? {
        kind: h.document.kind,
        url: getDriver(h.document.driver).signedUrl({ _id: profile._id, storage: { key: h.document.key }, format: h.document.kind === 'pdf' ? 'pdf' : 'webp' }, 'horoscope-doc'),
      }
    : null;
  return {
    locked: false,
    // A jathagam needs the birth date; it's shared only where the member chose to share their horoscope.
    dateOfBirth: profile.dob ? new Date(profile.dob).toISOString().slice(0, 10) : undefined,
    birthPlace: profile.birthPlace,
    timeOfBirth: h.timeOfBirth,
    rasi: h.rasi,
    nakshatra: h.nakshatra,
    lagnam: h.lagnam,
    dosham: h.dosham,
    chart,
    document: doc,
    ...(rel.isOwner ? { visibility: h.visibility || 'members' } : {}),
  };
}

/** Loads primary photos for many profiles in one query. */
async function primaryPhotosFor(userIds) {
  const photos = await ProfilePhoto.find({ user: { $in: userIds }, isPrimary: true, moderationStatus: 'active' });
  return new Map(photos.map((p) => [String(p.user), p]));
}

module.exports = {
  refreshCompletion,
  syncAccountState,
  serializePhoto,
  toCard,
  toPublicProfile,
  primaryPhotosFor,
  canViewPhoto,
  serializeHoroscope,
};
