const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');
const sharp = require('sharp');
const { createApp } = require('../src/app');

let mongo;
const app = createApp();
const api = () => request(app);
const CLIENT = { 'x-kn-client': 'web' };

function setupDb() {
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    await mongoose.connection.syncIndexes();
  });
  afterEach(async () => {
    await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
  });
  afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });
}

let seq = 0;
function dobForAge(age) {
  const d = new Date();
  return `${d.getUTCFullYear() - age}-01-01`;
}

function registration(overrides = {}) {
  seq += 1;
  return {
    fullName: `Test User ${seq}`,
    email: `user${seq}_${Date.now()}@example.com`,
    mobile: `98${String(10000000 + seq * 7919).slice(-8)}`,
    password: 'Secret123',
    dob: dobForAge(28),
    gender: 'female',
    maritalStatus: 'never_married',
    religion: 'Hindu',
    location: { city: 'Chennai', state: 'Tamil Nadu', country: 'India' },
    profileCreatedBy: 'self',
    acceptTerms: true,
    ...overrides,
  };
}

/** Registers and verifies both channels; returns { token, agent cookies, data }. */
async function createVerifiedUser(overrides = {}) {
  const data = registration(overrides);
  const reg = await api().post('/api/auth/register').send(data).expect(201);
  const v = await api().post('/api/auth/verify-otp').send({ identifier: data.email, channel: 'mobile', code: reg.body.devOtp.mobile }).expect(200);
  return { token: v.body.accessToken, data, cookie: v.headers['set-cookie'] };
}

const personal = (o = {}) => ({
  displayName: 'Priya S',
  heightCm: 162,
  maritalStatus: 'never_married',
  motherTongue: 'Tamil',
  religion: 'Hindu',
  community: 'Mudaliar',
  educationLevel: 'masters',
  educationDetail: 'M.Sc Physics',
  occupationSector: 'it_software',
  occupation: 'Software Engineer',
  city: 'Chennai',
  state: 'Tamil Nadu',
  country: 'India',
  about: 'Hello',
  ...o,
});
const family = (o = {}) => ({ familyType: 'nuclear', fatherOccupation: 'Retired', sisters: 1, ...o });
const preferences = (o = {}) => ({ ageMin: 25, ageMax: 35, religions: ['Hindu'], ...o });

/** Creates a verified user with a published profile. */
async function createMember({ user = {}, profile = {}, prefs = {} } = {}) {
  const u = await createVerifiedUser(user);
  const auth = { Authorization: `Bearer ${u.token}` };
  await api().put('/api/profile/me/personal').set(auth).send(personal(profile)).expect(200);
  await api().put('/api/profile/me/family').set(auth).send(family()).expect(200);
  const me = await api().put('/api/profile/me/preferences').set(auth).send(preferences(prefs)).expect(200);
  return { ...u, auth, profileCode: me.body.profile.profileCode };
}

async function imageBuffer(format = 'png', size = 400) {
  return sharp({ create: { width: size, height: size, channels: 3, background: '#c8a04b' } })
    .withMetadata({ exif: { IFD0: { Copyright: 'secret-gps' } } })
    [format]()
    .toBuffer();
}

module.exports = { api, setupDb, registration, createVerifiedUser, createMember, personal, family, preferences, dobForAge, imageBuffer, CLIENT, app };
