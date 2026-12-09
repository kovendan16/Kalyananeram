/**
 * Preference-based matching.
 *
 * score(prefs, candidate) -> 0..100: how well `candidate` satisfies `prefs`.
 *   An empty preference for a criterion counts as fully satisfied ("no preference").
 * mutualScore blends both directions so recommendations favour pairs that suit each other.
 * mandatoryFilter(prefs) turns the criteria a member marked "must have" into a MongoDB filter,
 *   so those candidates are excluded outright rather than merely ranked lower.
 */
const { MONTHLY_INCOME_RANGES } = require('../constants/options');
const { ageFromDob, dobFilterForAge, escapeRegex } = require('../utils');

const WEIGHTS = {
  age: 16,
  religion: 12,
  maritalStatus: 10,
  motherTongue: 9,
  education: 9,
  location: 8,
  community: 7,
  height: 7,
  occupation: 5,
  diet: 4,
  smoking: 4,
  drinking: 4,
  income: 3,
  physicalStatus: 2,
}; // sums to 100

const has = (list) => Array.isArray(list) && list.length > 0;
const inList = (list, value) => !has(list) || (value != null && list.includes(value));
const inListCI = (list, value) => !has(list) || (value != null && list.map((s) => s.toLowerCase()).includes(String(value).toLowerCase()));
const incomeRank = (r) => MONTHLY_INCOME_RANGES.indexOf(r);
/** Income bands at or above `min` (never includes prefer_not_to_say). */
const incomesAtLeast = (min) => MONTHLY_INCOME_RANGES.filter((r) => r !== 'prefer_not_to_say' && incomeRank(r) >= incomeRank(min));

function checks(prefs, c) {
  const age = ageFromDob(c.dob);
  return {
    age: age >= prefs.ageMin && age <= prefs.ageMax,
    height:
      c.heightCm == null
        ? !prefs.heightMinCm && !prefs.heightMaxCm
        : (!prefs.heightMinCm || c.heightCm >= prefs.heightMinCm) && (!prefs.heightMaxCm || c.heightCm <= prefs.heightMaxCm),
    religion: inList(prefs.religions, c.religion),
    community: inListCI(prefs.communities, c.community),
    maritalStatus: inList(prefs.maritalStatuses, c.maritalStatus),
    motherTongue: inList(prefs.motherTongues, c.motherTongue),
    education: inList(prefs.educationLevels, c.educationLevel),
    occupation: inList(prefs.occupationSectors, c.occupationSector),
    diet: inList(prefs.diets, c.diet),
    smoking: inList(prefs.smoking, c.smoking),
    drinking: inList(prefs.drinking, c.drinking),
    physicalStatus: inList(prefs.physicalStatuses, c.physicalStatus || 'normal'),
    income: !prefs.minMonthlyIncome || incomesAtLeast(prefs.minMonthlyIncome).includes(c.monthlyIncome),
    location: inListCI(prefs.countries, c.country) && inListCI(prefs.states, c.state) && inListCI(prefs.cities, c.city),
  };
}

const LABELS = {
  age: 'Age', height: 'Height', religion: 'Religion', community: 'Community', maritalStatus: 'Marital status',
  motherTongue: 'Mother tongue', education: 'Education', occupation: 'Profession', diet: 'Diet', smoking: 'Smoking',
  drinking: 'Drinking', income: 'Income', location: 'Location', physicalStatus: 'Physical status',
};
/** Criteria the viewer actually expressed a preference on (so "matched on" only lists meaningful ones). */
function expressed(prefs) {
  return {
    age: true,
    height: Boolean(prefs.heightMinCm || prefs.heightMaxCm),
    religion: has(prefs.religions),
    community: has(prefs.communities),
    maritalStatus: has(prefs.maritalStatuses),
    motherTongue: has(prefs.motherTongues),
    education: has(prefs.educationLevels),
    occupation: has(prefs.occupationSectors),
    diet: has(prefs.diets),
    smoking: has(prefs.smoking),
    drinking: has(prefs.drinking),
    physicalStatus: has(prefs.physicalStatuses),
    income: Boolean(prefs.minMonthlyIncome),
    location: has(prefs.countries) || has(prefs.states) || has(prefs.cities),
  };
}

function score(prefs, candidate) {
  if (!prefs) return { score: 50, matched: [] };
  const ok = checks(prefs, candidate);
  const exp = expressed(prefs);
  let total = 0;
  const matched = [];
  for (const [key, weight] of Object.entries(WEIGHTS)) {
    if (ok[key]) {
      total += weight;
      if (exp[key]) matched.push(LABELS[key]);
    }
  }
  return { score: total, matched };
}

/** viewer's preferences weigh 60%, the candidate's preferences (towards viewer) 40%. */
function mutualScore({ viewerPrefs, viewerProfile, candidate, candidatePrefs }) {
  const forward = score(viewerPrefs, candidate);
  const reverse = score(candidatePrefs, viewerProfile);
  // "matches X of your Y preferences": Y = criteria the viewer actually set
  const preferenceCount = viewerPrefs ? Object.values(expressed(viewerPrefs)).filter(Boolean).length : 0;
  return { matchPercent: Math.round(forward.score * 0.6 + reverse.score * 0.4), matchedOn: forward.matched, preferenceCount };
}

/** True when `candidate` passes every must-have criterion in `prefs`. */
function meetsMandatory(prefs, candidate) {
  if (!prefs?.mandatory?.length) return true;
  const ok = checks(prefs, candidate);
  return prefs.mandatory.every((k) => ok[k]);
}

const ciExact = (values) => values.map((v) => new RegExp(`^${escapeRegex(v)}$`, 'i'));

/** MongoDB conditions (to be AND-ed) equivalent to meetsMandatory, for use directly in discovery queries. */
function mandatoryFilter(prefs) {
  if (!prefs?.mandatory?.length) return [];
  const m = new Set(prefs.mandatory);
  const and = [];
  if (m.has('age')) and.push({ dob: dobFilterForAge(prefs.ageMin, prefs.ageMax) });
  if (m.has('height') && (prefs.heightMinCm || prefs.heightMaxCm)) {
    const h = {};
    if (prefs.heightMinCm) h.$gte = prefs.heightMinCm;
    if (prefs.heightMaxCm) h.$lte = prefs.heightMaxCm;
    and.push({ heightCm: h });
  }
  const list = (key, field, values) => m.has(key) && has(values) && and.push({ [field]: { $in: values } });
  list('maritalStatus', 'maritalStatus', prefs.maritalStatuses);
  list('religion', 'religion', prefs.religions);
  list('motherTongue', 'motherTongue', prefs.motherTongues);
  list('education', 'educationLevel', prefs.educationLevels);
  list('occupation', 'occupationSector', prefs.occupationSectors);
  list('diet', 'diet', prefs.diets);
  list('smoking', 'smoking', prefs.smoking);
  list('drinking', 'drinking', prefs.drinking);
  list('physicalStatus', 'physicalStatus', prefs.physicalStatuses);
  if (m.has('community') && has(prefs.communities)) and.push({ communityKey: { $in: prefs.communities.map((c) => c.toLowerCase()) } });
  if (m.has('income') && prefs.minMonthlyIncome) and.push({ monthlyIncome: { $in: incomesAtLeast(prefs.minMonthlyIncome) } });
  if (m.has('location')) {
    if (has(prefs.countries)) and.push({ country: { $in: ciExact(prefs.countries) } });
    if (has(prefs.states)) and.push({ state: { $in: ciExact(prefs.states) } });
    if (has(prefs.cities)) and.push({ cityKey: { $in: prefs.cities.map((c) => c.toLowerCase()) } });
  }
  return and;
}

module.exports = { score, mutualScore, meetsMandatory, mandatoryFilter, incomesAtLeast, WEIGHTS };
