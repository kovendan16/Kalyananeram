// Horoscope (jathagam) labels - Tamil + English. Keys match the server's option lists.

export const RASI = {
  mesham: { ta: 'மேஷம்', en: 'Mesham', west: 'Aries' },
  rishabam: { ta: 'ரிஷபம்', en: 'Rishabam', west: 'Taurus' },
  mithunam: { ta: 'மிதுனம்', en: 'Mithunam', west: 'Gemini' },
  kadagam: { ta: 'கடகம்', en: 'Kadagam', west: 'Cancer' },
  simmam: { ta: 'சிம்மம்', en: 'Simmam', west: 'Leo' },
  kanni: { ta: 'கன்னி', en: 'Kanni', west: 'Virgo' },
  thulam: { ta: 'துலாம்', en: 'Thulam', west: 'Libra' },
  viruchigam: { ta: 'விருச்சிகம்', en: 'Viruchigam', west: 'Scorpio' },
  dhanusu: { ta: 'தனுசு', en: 'Dhanusu', west: 'Sagittarius' },
  magaram: { ta: 'மகரம்', en: 'Magaram', west: 'Capricorn' },
  kumbam: { ta: 'கும்பம்', en: 'Kumbam', west: 'Aquarius' },
  meenam: { ta: 'மீனம்', en: 'Meenam', west: 'Pisces' },
};
export const RASI_KEYS = Object.keys(RASI); // index + 1 = house number in the chart

export const NAKSHATRA = {
  ashwini: ['அஸ்வினி', 'Ashwini'],
  bharani: ['பரணி', 'Bharani'],
  krittika: ['கார்த்திகை', 'Karthigai'],
  rohini: ['ரோகிணி', 'Rohini'],
  mrigashirsha: ['மிருகசீரிஷம்', 'Mirugasirisham'],
  thiruvathirai: ['திருவாதிரை', 'Thiruvathirai'],
  punarpoosam: ['புனர்பூசம்', 'Punarpoosam'],
  poosam: ['பூசம்', 'Poosam'],
  ayilyam: ['ஆயில்யம்', 'Ayilyam'],
  magam: ['மகம்', 'Magam'],
  pooram: ['பூரம்', 'Pooram'],
  uthiram: ['உத்திரம்', 'Uthiram'],
  hastham: ['அஸ்தம்', 'Hastham'],
  chithirai: ['சித்திரை', 'Chithirai'],
  swathi: ['சுவாதி', 'Swathi'],
  visakam: ['விசாகம்', 'Visakam'],
  anusham: ['அனுஷம்', 'Anusham'],
  kettai: ['கேட்டை', 'Kettai'],
  moolam: ['மூலம்', 'Moolam'],
  pooradam: ['பூராடம்', 'Pooradam'],
  uthiradam: ['உத்திராடம்', 'Uthiradam'],
  thiruvonam: ['திருவோணம்', 'Thiruvonam'],
  avittam: ['அவிட்டம்', 'Avittam'],
  sathayam: ['சதயம்', 'Sathayam'],
  poorattathi: ['பூரட்டாதி', 'Poorattathi'],
  uthirattathi: ['உத்திரட்டாதி', 'Uthirattathi'],
  revathi: ['ரேவதி', 'Revathi'],
};

export const DOSHAM = {
  none: 'No dosham',
  chevvai: 'Chevvai (Mangal) dosham',
  rahu_ketu: 'Rahu–Ketu dosham',
  other: 'Other dosham',
  not_sure: 'Not sure',
};

/** Chart bodies with Tamil chart abbreviations and English short names. */
export const BODIES = [
  { key: 'lagna', ta: 'ல', en: 'Asc', name: 'Lagnam (Ascendant)', taName: 'லக்னம்' },
  { key: 'sun', ta: 'சூ', en: 'Su', name: 'Sun', taName: 'சூரியன்' },
  { key: 'moon', ta: 'ச', en: 'Mo', name: 'Moon', taName: 'சந்திரன்' },
  { key: 'mars', ta: 'செ', en: 'Ma', name: 'Mars', taName: 'செவ்வாய்' },
  { key: 'mercury', ta: 'பு', en: 'Me', name: 'Mercury', taName: 'புதன்' },
  { key: 'jupiter', ta: 'கு', en: 'Ju', name: 'Jupiter', taName: 'குரு' },
  { key: 'venus', ta: 'சு', en: 'Ve', name: 'Venus', taName: 'சுக்கிரன்' },
  { key: 'saturn', ta: 'சனி', en: 'Sa', name: 'Saturn', taName: 'சனி' },
  { key: 'rahu', ta: 'ரா', en: 'Ra', name: 'Rahu', taName: 'ராகு' },
  { key: 'ketu', ta: 'கே', en: 'Ke', name: 'Ketu', taName: 'கேது' },
];

export const rasiText = (k) => (k && RASI[k] ? `${RASI[k].ta} · ${RASI[k].en} (${RASI[k].west})` : '');
export const nakshatraText = (k) => (k && NAKSHATRA[k] ? `${NAKSHATRA[k][0]} · ${NAKSHATRA[k][1]}` : '');
export const rasiOptions = () => RASI_KEYS.map((k) => ({ value: k, label: `${RASI[k].en} · ${RASI[k].ta}` }));
export const nakshatraOptions = () => Object.entries(NAKSHATRA).map(([k, [ta, en]]) => ({ value: k, label: `${en} · ${ta}` }));
export const houseOptions = () => RASI_KEYS.map((k, i) => ({ value: i + 1, label: `${i + 1}. ${RASI[k].en}` }));

/** South-Indian chart: fixed sign positions on a 4×4 grid (centre 2×2 is the title). */
export const SOUTH_INDIAN_LAYOUT = [
  { house: 12, row: 1, col: 1 },
  { house: 1, row: 1, col: 2 },
  { house: 2, row: 1, col: 3 },
  { house: 3, row: 1, col: 4 },
  { house: 11, row: 2, col: 1 },
  { house: 4, row: 2, col: 4 },
  { house: 10, row: 3, col: 1 },
  { house: 5, row: 3, col: 4 },
  { house: 9, row: 4, col: 1 },
  { house: 8, row: 4, col: 2 },
  { house: 7, row: 4, col: 3 },
  { house: 6, row: 4, col: 4 },
];
