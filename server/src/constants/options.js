// Shared option lists. Served to the client via GET /api/meta/options so both sides stay in sync.

const GENDERS = ['male', 'female'];
const MARITAL_STATUSES = ['never_married', 'divorced', 'widowed', 'awaiting_divorce', 'annulled'];
const PROFILE_CREATED_BY = ['self', 'parent', 'guardian', 'sibling', 'relative', 'friend', 'other'];
const RELIGIONS = [
  'Hindu', 'Muslim', 'Christian', 'Sikh', 'Jain', 'Buddhist', 'Parsi', 'Jewish', 'Spiritual', 'No religion', 'Other',
];
const MOTHER_TONGUES = [
  'Tamil', 'Telugu', 'Malayalam', 'Kannada', 'Hindi', 'Marathi', 'Bengali', 'Gujarati', 'Punjabi', 'Odia',
  'Urdu', 'Konkani', 'Tulu', 'Sourashtra', 'Assamese', 'English', 'Other',
];
const EDUCATION_LEVELS = [
  'high_school', 'diploma', 'bachelors', 'masters', 'doctorate', 'professional', 'other',
];
const OCCUPATION_SECTORS = [
  'private', 'government', 'business', 'self_employed', 'defence', 'medical', 'education',
  'it_software', 'engineering', 'finance', 'legal', 'arts_media', 'agriculture', 'student', 'not_working', 'other',
];
// Monthly income bands (₹). Ordered low → high (after prefer_not_to_say) so "at least X" comparisons work.
const MONTHLY_INCOME_RANGES = [
  'prefer_not_to_say', 'below_25k', '25k_50k', '50k_75k', '75k_1l', '1l_2l', '2l_5l', 'above_5l',
];
const HABIT_OPTIONS = ['no', 'occasionally', 'yes'];
const PHYSICAL_STATUSES = ['normal', 'physically_challenged'];
// Horoscope (jathagam). Rasi order matters: index + 1 = house number used by the birth chart (1 = Mesham/Aries).
const RASIS = ['mesham', 'rishabam', 'mithunam', 'kadagam', 'simmam', 'kanni', 'thulam', 'viruchigam', 'dhanusu', 'magaram', 'kumbam', 'meenam'];
const NAKSHATRAS = [
  'ashwini', 'bharani', 'krittika', 'rohini', 'mrigashirsha', 'thiruvathirai', 'punarpoosam', 'poosam', 'ayilyam', 'magam',
  'pooram', 'uthiram', 'hastham', 'chithirai', 'swathi', 'visakam', 'anusham', 'kettai', 'moolam', 'pooradam', 'uthiradam',
  'thiruvonam', 'avittam', 'sathayam', 'poorattathi', 'uthirattathi', 'revathi',
];
const DOSHAMS = ['none', 'chevvai', 'rahu_ketu', 'other', 'not_sure'];
const CHART_BODIES = ['lagna', 'sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'];
const HOROSCOPE_VISIBILITY = ['members', 'connections'];
// Partner-preference criteria a member can mark as "must have" (hard filter instead of a ranking signal).
const PREFERENCE_CRITERIA = [
  'age', 'height', 'maritalStatus', 'religion', 'community', 'motherTongue', 'education', 'occupation',
  'location', 'diet', 'smoking', 'drinking', 'income', 'physicalStatus',
];
const FAMILY_TYPES = ['joint', 'nuclear', 'extended', 'other'];
const FAMILY_STATUSES = ['middle_class', 'upper_middle_class', 'affluent', 'prefer_not_to_say'];
const SIBLING_RELATIONS = ['brother', 'sister'];
const SIBLING_STATUSES = ['working', 'married', 'studying'];
// Manual admin verification: yellow (in progress) -> blue (contact, photo, details checked) -> green (marriage consent confirmed)
const VERIFICATION_STAGES = ['none', 'in_progress', 'details_verified', 'consent_verified'];
const DIET = ['vegetarian', 'non_vegetarian', 'eggetarian', 'vegan', 'jain', 'any'];
// members = everyone of the opposite gender · shortlisted = only profiles the owner saved · connections = accepted interests
const PHOTO_VISIBILITY = ['members', 'shortlisted', 'connections'];
const HEIGHT_RANGE_CM = { min: 120, max: 220 };
const AGE_RANGE = { min: 18, max: 80 };

module.exports = {
  RASIS,
  NAKSHATRAS,
  DOSHAMS,
  CHART_BODIES,
  HOROSCOPE_VISIBILITY,
  GENDERS,
  MARITAL_STATUSES,
  PROFILE_CREATED_BY,
  RELIGIONS,
  MOTHER_TONGUES,
  EDUCATION_LEVELS,
  OCCUPATION_SECTORS,
  MONTHLY_INCOME_RANGES,
  HABIT_OPTIONS,
  PHYSICAL_STATUSES,
  PREFERENCE_CRITERIA,
  FAMILY_TYPES,
  FAMILY_STATUSES,
  VERIFICATION_STAGES,
  SIBLING_RELATIONS,
  SIBLING_STATUSES,
  DIET,
  PHOTO_VISIBILITY,
  HEIGHT_RANGE_CM,
  AGE_RANGE,
};
