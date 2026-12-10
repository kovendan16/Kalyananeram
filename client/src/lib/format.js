const SPECIAL = {
  male: 'Male',
  female: 'Female',
  never_married: 'Never married',
  awaiting_divorce: 'Awaiting divorce',
  it_software: 'IT / Software',
  self_employed: 'Self-employed',
  not_working: 'Not working',
  arts_media: 'Arts & media',
  high_school: 'High school',
  bachelors: "Bachelor's",
  masters: "Master's",
  doctorate: 'Doctorate',
  professional: 'Professional degree',
  non_vegetarian: 'Non-vegetarian',
  middle_class: 'Middle class',
  upper_middle_class: 'Upper-middle class',
  prefer_not_to_say: 'Prefer not to say',
  // monthly income
  below_25k: 'Below ₹25,000 / month',
  '25k_50k': '₹25,000 – 50,000 / month',
  '50k_75k': '₹50,000 – 75,000 / month',
  '75k_1l': '₹75,000 – 1 L / month',
  '1l_2l': '₹1 – 2 L / month',
  '2l_5l': '₹2 – 5 L / month',
  above_5l: 'Above ₹5 L / month',
  // physical status
  normal: 'Normal',
  physically_challenged: 'Physically challenged',
  // habits
  no: 'No',
  occasionally: 'Occasionally',
  yes: 'Yes',
  // report categories
  fake_profile: 'Fake profile',
  impersonation: 'Suspected impersonation',
  incorrect_identity: 'Incorrect identity details',
  stolen_photos: 'Stolen photographs',
  inappropriate_photos: 'Inappropriate photographs',
  harassment: 'Harassment',
  fraud_scam: 'Fraud or financial scam',
  suspicious_behaviour: 'Suspicious behaviour',
  underage: 'Underage user',
  spam: 'Spam',
  // report statuses
  submitted: 'Submitted',
  under_review: 'Under review',
  action_taken: 'Action taken',
  rejected: 'Rejected',
  closed: 'Closed',
  members: 'All members',
  shortlisted: 'Saved profiles only',
  connections: 'Accepted connections only',
};

export const label = (v) => {
  if (v == null || v === '') return '';
  if (SPECIAL[v]) return SPECIAL[v];
  const s = String(v).replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export const toOptions = (list = []) => list.map((v) => ({ value: v, label: label(v) }));

export const heightLabel = (cm) => {
  if (!cm) return '';
  const inches = Math.round(cm / 2.54);
  return `${Math.floor(inches / 12)}′${inches % 12}″ · ${cm} cm`;
};

/** One option per inch from 4′6″ to 7′0″, stored as cm. */
export const heightOptions = () => {
  const out = [];
  for (let inch = 54; inch <= 84; inch += 1) {
    const cm = Math.round(inch * 2.54);
    out.push({ value: cm, label: `${Math.floor(inch / 12)}′${inch % 12}″ (${cm} cm)` });
  }
  return out;
};

export const ageOptions = (min = 18, max = 70) => Array.from({ length: max - min + 1 }, (_, i) => ({ value: min + i, label: `${min + i} yrs` }));

export const listLabel = (arr) => (arr?.length ? arr.map(label).join(', ') : 'Open to all');

export const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('');

/** Latest allowed date of birth: legal age of marriage in India is 21 for men, 18 for women. */
export const maxDobForAdult = (gender) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - (gender === 'male' ? 21 : 18));
  return d.toISOString().slice(0, 10);
};

/** Minimum-income options for preferences/filters ("at least …"). */
const MIN_INCOME_LABEL = {
  '25k_50k': '₹25,000+ / month',
  '50k_75k': '₹50,000+ / month',
  '75k_1l': '₹75,000+ / month',
  '1l_2l': '₹1 L+ / month',
  '2l_5l': '₹2 L+ / month',
  above_5l: '₹5 L+ / month',
};
export const minIncomeOptions = () => Object.entries(MIN_INCOME_LABEL).map(([value, l]) => ({ value, label: l }));
export const minIncomeLabel = (v) => (v ? MIN_INCOME_LABEL[v] || label(v) : 'Any');

export const CRITERIA_LABEL = {
  age: 'Age',
  height: 'Height',
  maritalStatus: 'Marital status',
  religion: 'Religion',
  community: 'Community',
  motherTongue: 'Mother tongue',
  education: 'Education',
  occupation: 'Profession',
  location: 'Location',
  diet: 'Diet',
  smoking: 'Smoking',
  drinking: 'Drinking',
  income: 'Monthly income',
  physicalStatus: 'Physical status',
};
