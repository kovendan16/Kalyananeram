const { api, setupDb, registration, createVerifiedUser, dobForAge, CLIENT } = require('./helpers');
const { User, OtpCode, MatrimonialProfile, Session } = require('../src/models');

setupDb();

const cookieValue = (setCookie) => (setCookie || []).find((c) => c.startsWith('kn_rt='))?.split(';')[0];

describe('registration', () => {
  test('rejects users under 18 (backend validation)', async () => {
    const res = await api().post('/api/auth/register').send(registration({ dob: dobForAge(17) })).expect(422);
    expect(res.body.error.details.fields.dob).toMatch(/18/);
  });

  test('legal age of marriage: grooms must be 21, brides 18', async () => {
    const res = await api().post('/api/auth/register').send(registration({ gender: 'male', dob: dobForAge(20) })).expect(422);
    expect(res.body.error.details.fields.dob).toMatch(/21/);
    await api().post('/api/auth/register').send(registration({ gender: 'male', dob: dobForAge(22) })).expect(201);
    await api().post('/api/auth/register').send(registration({ gender: 'female', dob: dobForAge(19) })).expect(201);
  });

  test('records which terms version was accepted, and when', async () => {
    const data = registration();
    await api().post('/api/auth/register').send(data).expect(201);
    const user = await User.findOne({ email: data.email }).lean();
    expect(user.consent.termsVersion).toBe(require('../src/constants/legal').TERMS_VERSION);
    expect(Date.now() - new Date(user.consent.acceptedAt).getTime()).toBeLessThan(60000);
  });

  test('rejects weak passwords, bad mobile, missing consent', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send(registration({ password: 'short', mobile: '12345', acceptTerms: false }))
      .expect(422);
    expect(Object.keys(res.body.error.details.fields)).toEqual(expect.arrayContaining(['password', 'mobile', 'acceptTerms']));
  });

  test('stores only hashes: no raw password or OTP in the database', async () => {
    const data = registration();
    const res = await api().post('/api/auth/register').send(data).expect(201);
    const user = await User.findOne({ email: data.email }).select('+passwordHash').lean();
    expect(user.passwordHash).not.toContain(data.password);
    expect(user.mobile).toMatch(/^\+91\d{10}$/);
    expect(user.status).toBe('pending_verification');
    const otps = await OtpCode.find({ user: user._id }).lean();
    expect(otps).toHaveLength(1); // only the mobile code at registration; email is optional
    expect(otps[0].channel).toBe('mobile');
    for (const o of otps) expect(o.codeHash).not.toContain(res.body.devOtp.mobile);
  });

  test('prevents duplicate email or mobile once verified (mobile normalised)', async () => {
    const { data } = await createVerifiedUser();
    await api().post('/api/auth/register').send(registration({ email: data.email })).expect(409);
    const local = data.mobile; // "98xxxxxxxx"
    const res = await api().post('/api/auth/register').send(registration({ mobile: `+91 ${local}` })).expect(409);
    expect(res.body.error.details.fields.mobile).toBeDefined();
  });

  test('an abandoned unverified registration does not lock the email', async () => {
    const data = registration();
    await api().post('/api/auth/register').send(data).expect(201);
    await api().post('/api/auth/register').send({ ...data, fullName: 'Second Try' }).expect(201);
    expect(await User.countDocuments({ email: data.email })).toBe(1);
  });
});

describe('OTP verification', () => {
  test('mobile OTP alone activates the account and signs in; email stays optional', async () => {
    const data = registration();
    const reg = await api().post('/api/auth/register').send(data).expect(201);
    expect(reg.body.devOtp.email).toBeUndefined();

    const login1 = await api().post('/api/auth/login').send({ identifier: data.email, password: data.password }).expect(403);
    expect(login1.body.error.code).toBe('VERIFICATION_REQUIRED');

    const m = await api().post('/api/auth/verify-otp').send({ identifier: data.mobile, channel: 'mobile', code: reg.body.devOtp.mobile }).expect(200);
    expect(m.body.status).toBe('active');
    expect(m.body.accessToken).toBeDefined();
    expect(cookieValue(m.headers['set-cookie'])).toBeDefined();

    let profile = await MatrimonialProfile.findOne({}).lean();
    expect(profile.badges.mobile).toBe(true);
    expect(profile.badges.email).toBe(false);
    expect(profile.accountActive).toBe(true);

    // optional email verification later, from Settings
    const auth = { Authorization: `Bearer ${m.body.accessToken}` };
    const sent = await api().post('/api/account/verify/send').set(auth).send({ channel: 'email' }).expect(200);
    await api().post('/api/account/verify/confirm').set(auth).send({ channel: 'email', code: sent.body.devOtp === '000000' ? '111111' : '000000' }).expect(400);
    const ok = await api().post('/api/account/verify/confirm').set(auth).send({ channel: 'email', code: sent.body.devOtp }).expect(200);
    expect(ok.body.user.emailVerified).toBe(true);
    profile = await MatrimonialProfile.findOne({}).lean();
    expect(profile.badges.email).toBe(true);
  });

  test('wrong codes are rejected and attempts are capped', async () => {
    const data = registration();
    const reg = await api().post('/api/auth/register').send(data).expect(201);
    const wrong = reg.body.devOtp.mobile === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i += 1) {
      await api().post('/api/auth/verify-otp').send({ identifier: data.email, channel: 'mobile', code: wrong }).expect(400);
    }
    const res = await api().post('/api/auth/verify-otp').send({ identifier: data.email, channel: 'mobile', code: reg.body.devOtp.mobile }).expect(429);
    expect(res.body.error.code).toBe('OTP_TOO_MANY_ATTEMPTS');
  });

  test('resend invalidates the previous code', async () => {
    const data = registration();
    const reg = await api().post('/api/auth/register').send(data).expect(201);
    const resent = await api().post('/api/auth/resend-otp').send({ identifier: data.email, channel: 'mobile' }).expect(200);
    if (resent.body.devOtp !== reg.body.devOtp.mobile) {
      await api().post('/api/auth/verify-otp').send({ identifier: data.email, channel: 'mobile', code: reg.body.devOtp.mobile }).expect(400);
    }
    await api().post('/api/auth/verify-otp').send({ identifier: data.email, channel: 'mobile', code: resent.body.devOtp }).expect(200);
  });
});

describe('SMS alerts', () => {
  test('a new interest sends an SMS to a verified member, respects the opt-out and the daily cap', async () => {
    const notifications = require('../src/services/notifications');
    const env = require('../src/config/env');
    const spy = jest.spyOn(notifications.sms, 'send');
    const { createMember } = require('./helpers');
    const bride = await createMember({ user: { gender: 'female' } });
    const groom = await createMember({ user: { gender: 'male' } });
    await api().post(`/api/interests/to/${bride.profileCode}`).set(groom.auth).send({}).expect(201);
    await new Promise((r) => setTimeout(r, 100)); // alerts are fire-and-forget
    const texts = spy.mock.calls.map((c) => c[0]).filter((m) => m.text && !m.otp);
    expect(texts).toHaveLength(1);
    expect(texts[0].text).toContain('sent you an interest');
    expect(texts[0].text).not.toMatch(/\+91|@/); // no contact details in the SMS

    // opt-out
    const alerts = require('../src/services/alert.service');
    await api().patch('/api/account/alerts').set(bride.auth).send({ smsInterests: false }).expect(200);
    spy.mockClear();
    const brideUser = await User.findOne({ gender: 'female' });
    await alerts.alert(brideUser._id, 'interest_received', null);
    expect(spy).not.toHaveBeenCalled();

    // daily cap
    await api().patch('/api/account/alerts').set(bride.auth).send({ smsInterests: true }).expect(200);
    for (let i = 0; i < env.sms.dailyCap + 3; i += 1) await alerts.alert(brideUser._id, 'interest_received', null);
    expect(spy.mock.calls.filter((c) => !c[0].otp).length).toBe(env.sms.dailyCap - 1); // one already used today
    spy.mockRestore();
  });
});

describe('login, refresh and logout', () => {
  test('logs in with email or mobile; wrong password is generic', async () => {
    const { data } = await createVerifiedUser();
    await api().post('/api/auth/login').send({ identifier: data.email, password: data.password }).expect(200);
    const byMobile = await api().post('/api/auth/login').send({ identifier: data.mobile, password: data.password }).expect(200);
    expect(byMobile.body.user.email).toBe(data.email);
    const bad = await api().post('/api/auth/login').send({ identifier: data.email, password: 'Nope12345' }).expect(401);
    const unknown = await api().post('/api/auth/login').send({ identifier: 'nobody@example.com', password: 'Nope12345' }).expect(401);
    expect(bad.body.error.message).toBe(unknown.body.error.message);
  });

  test('locks the account after repeated failures', async () => {
    const { data } = await createVerifiedUser();
    for (let i = 0; i < 5; i += 1) await api().post('/api/auth/login').send({ identifier: data.email, password: 'Wrong1234' }).expect(401);
    const res = await api().post('/api/auth/login').send({ identifier: data.email, password: data.password }).expect(429);
    expect(res.body.error.code).toBe('ACCOUNT_LOCKED');
  });

  test('refresh rotates the token, and reusing an old token revokes the family', async () => {
    const { data } = await createVerifiedUser();
    const login = await api().post('/api/auth/login').send({ identifier: data.email, password: data.password }).expect(200);
    const rt1 = cookieValue(login.headers['set-cookie']);

    await api().post('/api/auth/refresh').set('Cookie', rt1).expect(400); // missing CSRF header
    const r1 = await api().post('/api/auth/refresh').set(CLIENT).set('Cookie', rt1).expect(200);
    const rt2 = cookieValue(r1.headers['set-cookie']);
    expect(rt2).not.toBe(rt1);

    // Within the grace window a concurrent reuse (two tabs) is rejected but does not kill the session.
    await api().post('/api/auth/refresh').set(CLIENT).set('Cookie', rt1).expect(401);
    const r2 = await api().post('/api/auth/refresh').set(CLIENT).set('Cookie', rt2).expect(200);
    const rt3 = cookieValue(r2.headers['set-cookie']);

    // After the grace window, replaying an old token is treated as theft and revokes the family.
    await Session.updateMany({ revokedReason: 'rotated' }, { $set: { revokedAt: new Date(Date.now() - 60_000) } });
    await api().post('/api/auth/refresh').set(CLIENT).set('Cookie', rt2).expect(401);
    await api().post('/api/auth/refresh').set(CLIENT).set('Cookie', rt3).expect(401); // family revoked
  });

  test('logout revokes the refresh token', async () => {
    const { data } = await createVerifiedUser();
    const login = await api().post('/api/auth/login').send({ identifier: data.email, password: data.password });
    const rt = cookieValue(login.headers['set-cookie']);
    await api().post('/api/auth/logout').set(CLIENT).set('Cookie', rt).expect(204);
    await api().post('/api/auth/refresh').set(CLIENT).set('Cookie', rt).expect(401);
  });

  test('protected routes need a valid token', async () => {
    await api().get('/api/auth/me').expect(401);
    await api().get('/api/auth/me').set('Authorization', 'Bearer garbage').expect(401);
  });

  test('/me never returns the password hash', async () => {
    const { token } = await createVerifiedUser();
    const res = await api().get('/api/auth/me').set('Authorization', `Bearer ${token}`).expect(200);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2[aby]\$/);
  });
});

describe('forgot / reset password', () => {
  test('same response for unknown accounts', async () => {
    const res = await api().post('/api/auth/forgot-password').send({ identifier: 'ghost@example.com' }).expect(200);
    expect(res.body).toEqual({ sent: true });
  });

  test('resets with OTP, revokes sessions, old password stops working', async () => {
    const { data, cookie } = await createVerifiedUser();
    const f = await api().post('/api/auth/forgot-password').send({ identifier: data.email }).expect(200);
    await api().post('/api/auth/reset-password').send({ identifier: data.email, code: f.body.devOtp, newPassword: 'NewSecret456' }).expect(200);
    await api().post('/api/auth/login').send({ identifier: data.email, password: data.password }).expect(401);
    await api().post('/api/auth/login').send({ identifier: data.email, password: 'NewSecret456' }).expect(200);
    await api().post('/api/auth/refresh').set(CLIENT).set('Cookie', cookieValue(cookie)).expect(401);
  });
});

describe('account deactivation and deletion', () => {
  test('deactivation hides the account; logging in reactivates it', async () => {
    const { data, token } = await createVerifiedUser();
    const auth = { Authorization: `Bearer ${token}` };
    await api().post('/api/account/deactivate').set(auth).send({ password: 'wrong' }).expect(401);
    await api().post('/api/account/deactivate').set(auth).send({ password: data.password }).expect(200);
    expect((await MatrimonialProfile.findOne({}).lean()).accountActive).toBe(false);
    await api().get('/api/profile/me').set(auth).expect(403);
    const login = await api().post('/api/auth/login').send({ identifier: data.email, password: data.password }).expect(200);
    expect(login.body.reactivated).toBe(true);
    expect((await MatrimonialProfile.findOne({}).lean()).accountActive).toBe(true);
  });

  test('deletion scrubs PII and frees the email for re-registration', async () => {
    const { data, token } = await createVerifiedUser();
    await api().post('/api/account/delete').set('Authorization', `Bearer ${token}`).send({ password: data.password }).expect(200);
    const u = await User.findOne({ status: 'deleted' }).lean();
    expect(u.email).not.toBe(data.email);
    expect(u.fullName).toBe('Deleted member');
    expect(await MatrimonialProfile.countDocuments()).toBe(0);
    await api().post('/api/auth/login').send({ identifier: data.email, password: data.password }).expect(401);
    await api().post('/api/auth/register').send(registration({ email: data.email, mobile: data.mobile })).expect(201);
  });
});

describe('login with mobile OTP', () => {
  const { createMember: cm } = require('./helpers');
  test('sends a code to a registered mobile and signs in with it', async () => {
    const m = await cm({ user: { gender: 'female' } });
    const req = await api().post('/api/auth/login/otp/request').set(CLIENT).send({ mobile: m.data.mobile }).expect(200);
    expect(req.body.sent).toBe(true);
    expect(req.body.devOtp).toMatch(/^\d{6}$/);
    await api().post('/api/auth/login/otp/verify').set(CLIENT).send({ mobile: m.data.mobile, code: req.body.devOtp === '000000' ? '111111' : '000000' }).expect(400);
    const ok = await api().post('/api/auth/login/otp/verify').set(CLIENT).send({ mobile: m.data.mobile, code: req.body.devOtp }).expect(200);
    expect(ok.body.accessToken).toBeTruthy();
    expect(ok.headers['set-cookie'].join(';')).toContain('kn_rt=');
    // a code can only be used once
    await api().post('/api/auth/login/otp/verify').set(CLIENT).send({ mobile: m.data.mobile, code: req.body.devOtp }).expect(400);
  });

  test('gives the same answer for unknown numbers and rejects emails', async () => {
    const r = await api().post('/api/auth/login/otp/request').set(CLIENT).send({ mobile: '9876500000' }).expect(200);
    expect(r.body).toMatchObject({ sent: true });
    expect(r.body.devOtp).toBeUndefined();
    await api().post('/api/auth/login/otp/request').set(CLIENT).send({ mobile: 'someone@example.com' }).expect(422);
  });
});

describe('registering without an email', () => {
  test('mobile-only members verify their mobile and log in with mobile + password', async () => {
    const a = registration({ email: '' });
    const reg = await api().post('/api/auth/register').send(a).expect(201);
    expect(reg.body.verification).toMatchObject({ hasEmail: false, maskedEmail: null });
    expect(reg.body.devOtp.email).toBeUndefined();
    const v = await api().post('/api/auth/verify-otp').send({ identifier: a.mobile, channel: 'mobile', code: reg.body.devOtp.mobile }).expect(200);
    expect(v.body.status).toBe('active');
    expect(v.body.accessToken).toBeTruthy();

    // a second member without email is fine (email uniqueness only applies to real addresses)
    const b = registration();
    delete b.email;
    await api().post('/api/auth/register').send(b).expect(201);

    const login = await api().post('/api/auth/login').set(CLIENT).send({ identifier: a.mobile, password: a.password }).expect(200);
    expect(login.body.user.email).toBeUndefined();
    await api().post('/api/auth/register').send(registration({ email: 'not-an-email' })).expect(422);
  });
});

describe('login identifiers', () => {
  test('accepts profile ID (any case), email or mobile with the password', async () => {
    const { createMember: cm } = require('./helpers');
    const m = await cm({ user: { gender: 'male' } });
    for (const identifier of [m.profileCode, m.profileCode.toLowerCase(), m.data.email, m.data.mobile]) {
      await api().post('/api/auth/login').set(CLIENT).send({ identifier, password: m.data.password }).expect(200);
    }
    await api().post('/api/auth/login').set(CLIENT).send({ identifier: m.profileCode, password: 'wrong-pass' }).expect(401);
    await api().post('/api/auth/login').set(CLIENT).send({ identifier: 'KN99999', password: m.data.password }).expect(401);
  });
});

describe('member changes contact details', () => {
  test('new mobile/email needs the password and a code sent to the new contact; email can be removed', async () => {
    const { token, data } = await createVerifiedUser();
    const auth = { Authorization: `Bearer ${token}` };
    const other = await createVerifiedUser();

    await api().post('/api/account/contact/change').set(auth).send({ channel: 'mobile', value: '9123456780', password: 'Wrong1234' }).expect(401);
    await api().post('/api/account/contact/change').set(auth).send({ channel: 'mobile', value: other.data.mobile, password: data.password }).expect(409);
    const sent = await api().post('/api/account/contact/change').set(auth).send({ channel: 'mobile', value: '9123456780', password: data.password }).expect(200);
    // nothing changes before the code is confirmed
    expect((await User.findOne({ email: data.email })).mobile).not.toBe('+919123456780');
    const done = await api().post('/api/account/contact/confirm').set(auth).send({ channel: 'mobile', code: sent.body.devOtp }).expect(200);
    expect(done.body.user.mobile).toBe('+919123456780');
    expect(done.body.user.mobileVerified).toBe(true);
    await api().post('/api/auth/login').send({ identifier: '9123456780', password: data.password }).expect(200);

    const e = await api().post('/api/account/contact/change').set(auth).send({ channel: 'email', value: 'new.me@example.com', password: data.password }).expect(200);
    const de = await api().post('/api/account/contact/confirm').set(auth).send({ channel: 'email', code: e.body.devOtp }).expect(200);
    expect(de.body.user).toMatchObject({ email: 'new.me@example.com', emailVerified: true });

    const rm = await api().post('/api/account/contact/remove-email').set(auth).send({ password: data.password }).expect(200);
    expect(rm.body.user.email).toBeUndefined();
  });
});
