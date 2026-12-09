/**
 * Demo data for local development. Creates verified members with complete profiles and no photos
 * (the app shows its default picture). Never run against production.
 *
 *   npm run seed          (uses MONGO_URI, or the local dev DB)
 *
 * The dev server also calls seedDemo() automatically when the database is empty.
 */
const bcrypt = require('bcryptjs');
const env = require('../src/config/env');
const { User, MatrimonialProfile, PartnerPreference } = require('../src/models');
const { refreshCompletion } = require('../src/services/profile.service');

const DEMO_PASSWORD = 'Demo@1234';

const BRIDES = ['Priya', 'Divya', 'Kavya', 'Meera', 'Anjali', 'Lakshmi', 'Nandhini', 'Sneha', 'Aishwarya', 'Revathi', 'Fathima', 'Sharon', 'Harini', 'Pooja', 'Deepa', 'Swathi', 'Janani', 'Keerthana', 'Ramya', 'Sangeetha'];
const GROOMS = ['Arun', 'Karthik', 'Vignesh', 'Suresh', 'Rahul', 'Prakash', 'Ashwin', 'Dinesh', 'Gokul', 'Hari', 'Imran', 'Joseph', 'Manoj', 'Naveen', 'Sathish', 'Vijay', 'Senthil', 'Bala', 'Ganesh', 'Rajesh'];
const SURNAMES = ['K', 'R', 'S', 'M', 'V', 'N', 'P', 'A'];
const CITIES = [['Chennai', 'Tamil Nadu'], ['Coimbatore', 'Tamil Nadu'], ['Madurai', 'Tamil Nadu'], ['Bengaluru', 'Karnataka'], ['Hyderabad', 'Telangana'], ['Kochi', 'Kerala'], ['Tiruchirappalli', 'Tamil Nadu'], ['Pune', 'Maharashtra'], ['Salem', 'Tamil Nadu']];
const COMMUNITIES = { Hindu: ['Mudaliar', 'Pillai', 'Iyer', 'Iyengar', 'Chettiar', 'Nadar', 'Gounder', 'Naidu', 'Vanniyar', 'Thevar'], Christian: ['Roman Catholic', 'CSI', 'Pentecost'], Muslim: ['Sunni', 'Labbai', 'Rowther'] };
const JOBS = [['it_software', 'Software Engineer'], ['medical', 'Doctor'], ['finance', 'Chartered Accountant'], ['education', 'Professor'], ['government', 'Bank Officer'], ['engineering', 'Civil Engineer'], ['business', 'Business Owner'], ['private', 'Marketing Manager'], ['legal', 'Advocate'], ['it_software', 'Data Scientist']];
const EDU = [['bachelors', 'B.E. Computer Science'], ['masters', 'M.B.A.'], ['professional', 'M.B.B.S.'], ['masters', 'M.Tech'], ['bachelors', 'B.Com'], ['doctorate', 'Ph.D. Chemistry'], ['professional', 'C.A.']];

const pick = (arr, i) => arr[i % arr.length];

async function createMember(i, gender, opts = {}) {
  const first = gender === 'female' ? pick(BRIDES, i) : pick(GROOMS, i);
  const fullName = opts.fullName || `${first} ${pick(SURNAMES, i * 3)}`;
  const religion = i % 9 === 4 ? 'Christian' : i % 11 === 7 ? 'Muslim' : 'Hindu';
  const community = pick(COMMUNITIES[religion], i);
  const [city, state] = pick(CITIES, i);
  const age = gender === 'female' ? 23 + (i % 9) : 26 + (i % 10);
  const dob = new Date(Date.UTC(new Date().getUTCFullYear() - age, i % 12, 1 + (i % 27)));
  const [occupationSector, occupation] = pick(JOBS, i);
  const [educationLevel, educationDetail] = pick(EDU, i);
  const now = Date.now();

  const user = await User.create({
    fullName,
    email: opts.email || `demo.${gender}.${i}@kalyananeram.test`,
    mobile: opts.mobile || `+9190000${String(i).padStart(2, '0')}${gender === 'female' ? '11' : '22'}${String(i % 10)}`,
    passwordHash: await bcrypt.hash(DEMO_PASSWORD, 10),
    dob,
    gender,
    maritalStatus: i % 13 === 5 ? 'divorced' : 'never_married',
    religion,
    community,
    location: { city, state, country: 'India' },
    profileCreatedBy: i % 3 === 0 ? 'parent' : 'self',
    emailVerifiedAt: new Date(),
    mobileVerifiedAt: new Date(),
    status: 'active',
    lastActiveAt: new Date(now - (i % 6) * 86400000 * (i % 4)),
  });

  const profile = new MatrimonialProfile({
    user: user._id,
    gender,
    dob,
    profileCreatedBy: user.profileCreatedBy,
    displayName: fullName,
    heightCm: gender === 'female' ? 152 + (i % 16) : 165 + (i % 20),
    maritalStatus: user.maritalStatus,
    motherTongue: i % 7 === 3 ? 'Telugu' : i % 8 === 5 ? 'Malayalam' : 'Tamil',
    religion,
    community,
    diet: i % 2 ? 'vegetarian' : 'non_vegetarian',
    educationLevel,
    educationDetail,
    occupationSector,
    occupation,
    monthlyIncome: pick(['50k_75k', '75k_1l', '1l_2l', '2l_5l', 'prefer_not_to_say'], i),
    smoking: i % 9 === 4 ? 'occasionally' : 'no',
    drinking: pick(['no', 'no', 'occasionally', 'no'], i),
    showInPublicShowcase: true,
    city,
    state,
    country: 'India',
    about: `${first} is a warm, family-oriented ${occupation.toLowerCase()} based in ${city}. Enjoys music, travel and good conversations, and is looking for a kind, respectful partner to build a happy home with.`,
    family: {
      fatherOccupation: pick(['Retired Government Officer', 'Business', 'Teacher', 'Farmer', 'Bank Manager'], i),
      motherOccupation: pick(['Homemaker', 'Teacher', 'Doctor', 'Homemaker'], i),
      brothers: i % 3,
      sisters: (i + 1) % 2,
      familyType: i % 3 ? 'nuclear' : 'joint',
      familyStatus: pick(['middle_class', 'upper_middle_class', 'affluent'], i),
      familyLocation: `${city}, ${state}`,
      aboutFamily: 'A close-knit family that values tradition, education and mutual respect.',
    },
    badges: { email: true, mobile: true, identity: false, selfie: false },
    accountActive: true,
    lastActiveAt: user.lastActiveAt,
    createdAt: new Date(now - i * 86400000 * 2),
  });
  await profile.save();

  await PartnerPreference.create({
    user: user._id,
    ageMin: gender === 'female' ? age : Math.max(21, age - 7),
    ageMax: gender === 'female' ? age + 7 : age,
    religions: [religion],
    motherTongues: i % 2 ? ['Tamil'] : [],
    maritalStatuses: ['never_married'],
  });

  await refreshCompletion(profile);
  return user;
}

async function seedDemo({ count = 20 } = {}) {
  if (env.isProd) throw new Error('Refusing to seed demo data in production');
  await createMember(0, 'male', { fullName: 'Arun Kumar', email: 'groom@demo.kn', mobile: '+919000000001' });
  await createMember(0, 'female', { fullName: 'Priya Raman', email: 'bride@demo.kn', mobile: '+919000000002' });
  for (let i = 1; i < count; i += 1) {
    await createMember(i, 'female');
    await createMember(i, 'male');
  }
  console.log(`[seed] created ${count * 2} demo members. Log in as groom@demo.kn or bride@demo.kn / ${DEMO_PASSWORD}`);
}

module.exports = { seedDemo, DEMO_PASSWORD };

if (require.main === module) {
  const { connectDb, disconnectDb } = require('../src/config/db');
  (async () => {
    await connectDb();
    if ((await User.countDocuments()) > 0 && !process.argv.includes('--force')) {
      console.log('[seed] database not empty - skipping (use --force to add anyway)');
    } else {
      await seedDemo();
    }
    await disconnectDb();
  })().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
