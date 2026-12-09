// Runs with OTP_VERIFICATION=false (set before the app is loaded for this test file).
process.env.OTP_VERIFICATION = 'false';
const { api, setupDb, registration, personal, family, preferences } = require('./helpers');
const { User, MatrimonialProfile, OtpCode } = require('../src/models');

setupDb();

describe('registration with OTP verification switched off', () => {
  test('account is active and signed in immediately, but NOT marked verified', async () => {
    const data = registration({ physicalStatus: 'physically_challenged' });
    const res = await api().post('/api/auth/register').send(data).expect(201);
    expect(res.body.next).toBe('profile');
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.user.emailVerified).toBe(false);
    expect(res.body.user.mobileVerified).toBe(false);
    expect(await OtpCode.countDocuments()).toBe(0); // no codes sent

    const u = await User.findOne({ email: data.email }).lean();
    expect(u.status).toBe('active');
    const p = await MatrimonialProfile.findOne({ user: u._id }).lean();
    expect(p.badges.email || p.badges.mobile).toBe(false);
    expect(p.physicalStatus).toBe('physically_challenged');

    await api().post('/api/auth/login').send({ identifier: data.email, password: data.password }).expect(200);
    await api().post('/api/auth/login').send({ identifier: data.mobile, password: data.password }).expect(200);
  });

  test('physical status: profile field, preference must-have and search filter', async () => {
    const make = async (gender, ps, prefs = {}) => {
      const r = await api().post('/api/auth/register').send(registration({ gender })).expect(201);
      const auth = { Authorization: `Bearer ${r.body.accessToken}` };
      await api().put('/api/profile/me/personal').set(auth).send(personal({ physicalStatus: ps, disabilityDetails: ps === 'normal' ? '' : 'Uses a wheelchair' })).expect(200);
      await api().put('/api/profile/me/family').set(auth).send(family()).expect(200);
      const me = await api().put('/api/profile/me/preferences').set(auth).send(preferences(prefs)).expect(200);
      return { auth, code: me.body.profile.profileCode };
    };
    const viewer = await make('male', 'normal', { physicalStatuses: ['normal'], mandatory: ['physicalStatus'] });
    const a = await make('female', 'normal');
    const b = await make('female', 'physically_challenged');

    const rec = await api().get('/api/discovery/recommended').set(viewer.auth).expect(200);
    expect(rec.body.items.map((i) => i.profileCode)).toEqual([a.code]);
    const all = await api().get('/api/discovery/search?mustHaves=false&physicalStatus=physically_challenged').set(viewer.auth).expect(200);
    expect(all.body.items.map((i) => i.profileCode)).toEqual([b.code]);
    const detail = await api().get(`/api/profiles/${b.code}`).set(viewer.auth).expect(200);
    expect(detail.body.profile).toMatchObject({ physicalStatus: 'physically_challenged', disabilityDetails: 'Uses a wheelchair' });
    await api().put('/api/profile/me/personal').set(viewer.auth).send(personal({ physicalStatus: 'other' })).expect(422);
  });
});
