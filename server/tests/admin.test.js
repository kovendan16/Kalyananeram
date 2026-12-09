const bcrypt = require('bcryptjs');
const { api, setupDb, createMember, CLIENT } = require('./helpers');
const { Admin, AuditLog, User, MatrimonialProfile, ModerationAction } = require('../src/models');

setupDb();

const PASSWORD = 'AdminPass123';
let n = 0;
async function adminSession(role = 'super_admin', status = 'active') {
  n += 1;
  const email = `${role}.${n}@kn.test`;
  await Admin.create({ name: `${role} ${n}`, email, role, status, passwordHash: await bcrypt.hash(PASSWORD, 4) });
  if (status !== 'active') return { email };
  const res = await api().post('/api/admin/auth/login').send({ email, password: PASSWORD }).expect(200);
  const cookie = res.headers['set-cookie'].find((c) => c.startsWith('kn_art=')).split(';')[0];
  return { email, auth: { Authorization: `Bearer ${res.body.accessToken}` }, cookie, admin: res.body.admin };
}
const userIdOf = async (m) => String((await User.findOne({ email: m.data.email }))._id);

describe('admin authentication', () => {
  test('member and admin tokens are not interchangeable', async () => {
    const m = await createMember();
    const a = await adminSession();
    await api().get('/api/admin/stats').set(m.auth).expect(401);
    await api().get('/api/auth/me').set(a.auth).expect(401);
  });

  test('wrong password is generic, disabled admins cannot log in, refresh rotates', async () => {
    const a = await adminSession();
    await api().post('/api/admin/auth/login').send({ email: a.email, password: 'nope' }).expect(401);
    const d = await adminSession('moderator', 'disabled');
    await api().post('/api/admin/auth/login').send({ email: d.email, password: PASSWORD }).expect(403);
    const r = await api().post('/api/admin/auth/refresh').set(CLIENT).set('Cookie', a.cookie).expect(200);
    expect(r.body.admin.role).toBe('super_admin');
    // a member refresh cookie value can't be used on the admin endpoint
    const m = await createMember();
    const memberCookie = m.cookie.find((c) => c.startsWith('kn_rt=')).split(';')[0].replace('kn_rt=', 'kn_art=');
    await api().post('/api/admin/auth/refresh').set(CLIENT).set('Cookie', memberCookie).expect(401);
  });
});

describe('role permissions', () => {
  test('support agent: can view members with contact details, cannot moderate or manage admins', async () => {
    const m = await createMember();
    const s = await adminSession('support_agent');
    const list = await api().get('/api/admin/users').set(s.auth).expect(200);
    expect(list.body.items[0].email).toBe(m.data.email);
    const id = await userIdOf(m);
    await api().post(`/api/admin/users/${id}/moderate`).set(s.auth).send({ action: 'suspend', reason: 'testing perms' }).expect(403);
    await api().get('/api/admin/admins').set(s.auth).expect(403);
    await api().get('/api/admin/audit-logs').set(s.auth).expect(403);
  });

  test('moderator sees masked contact details; verification manager sees full numbers (they phone members)', async () => {
    const m = await createMember();
    const mod = await adminSession('moderator');
    let list = await api().get('/api/admin/users').set(mod.auth).expect(200);
    expect(list.body.items[0].email).not.toBe(m.data.email);
    expect(list.body.items[0].contactMasked).toBe(true);
    const v = await adminSession('verification_manager');
    list = await api().get('/api/admin/users').set(v.auth).expect(200);
    expect(list.body.items[0].mobile).toBe(`+91${m.data.mobile}`);
    expect(list.body.items[0].contactMasked).toBe(false);
  });

  test('moderator can ban but cannot delete accounts', async () => {
    const m = await createMember();
    const mod = await adminSession('moderator');
    const id = await userIdOf(m);
    await api().post(`/api/admin/users/${id}/moderate`).set(mod.auth).send({ action: 'ban', reason: 'Confirmed fraud' }).expect(200);
    await api().post(`/api/admin/users/${id}/delete`).set(mod.auth).send({ reason: 'Not allowed' }).expect(403);
  });
});

describe('moderation', () => {
  test('suspension hides the profile, revokes sessions, blocks login; restore reverses it; all audited', async () => {
    const viewer = await createMember({ user: { gender: 'male' } });
    const target = await createMember({ user: { gender: 'female' } });
    const a = await adminSession();
    const id = await userIdOf(target);

    await api().post(`/api/admin/users/${id}/moderate`).set(a.auth).send({ action: 'suspend' }).expect(422); // reason required
    await api().post(`/api/admin/users/${id}/moderate`).set(a.auth).send({ action: 'suspend', reason: 'Harassment reports', durationDays: 7 }).expect(200);

    expect((await api().get('/api/discovery/search').set(viewer.auth)).body.total).toBe(0);
    await api().get(`/api/profiles/${target.profileCode}`).set(viewer.auth).expect(404);
    await api().get('/api/profile/me').set(target.auth).expect(403);
    const login = await api().post('/api/auth/login').send({ identifier: target.data.email, password: target.data.password }).expect(403);
    expect(login.body.error.code).toBe('ACCOUNT_SUSPENDED');

    await api().post(`/api/admin/users/${id}/moderate`).set(a.auth).send({ action: 'restore', reason: 'Appeal accepted' }).expect(200);
    expect((await api().get('/api/discovery/search').set(viewer.auth)).body.total).toBe(1);
    await api().post('/api/auth/login').send({ identifier: target.data.email, password: target.data.password }).expect(200);

    const logs = await AuditLog.find({ targetId: id }).sort({ createdAt: 1 }).lean();
    expect(logs.map((l) => l.action)).toEqual(['user.suspend', 'user.restore']);
    expect(logs[0].reason).toBe('Harassment reports');
    expect(String(logs[0].actor)).toBe(String(a.admin.id));
    expect(await ModerationAction.countDocuments({ user: id })).toBe(2);
  });

  test('timed suspension lifts automatically at login after it expires', async () => {
    const m = await createMember();
    const a = await adminSession();
    const id = await userIdOf(m);
    await api().post(`/api/admin/users/${id}/moderate`).set(a.auth).send({ action: 'suspend', reason: 'Cooling off', durationDays: 1 }).expect(200);
    await User.updateOne({ _id: id }, { $set: { statusUntil: new Date(Date.now() - 1000) } });
    await api().post('/api/auth/login').send({ identifier: m.data.email, password: m.data.password }).expect(200);
    expect((await MatrimonialProfile.findOne({ user: id })).accountActive).toBe(true);
  });

  test('restricted members can still log in and browse but are hidden from discovery', async () => {
    const viewer = await createMember({ user: { gender: 'male' } });
    const target = await createMember({ user: { gender: 'female' } });
    const a = await adminSession();
    await api().post(`/api/admin/users/${await userIdOf(target)}/moderate`).set(a.auth).send({ action: 'restrict', reason: 'Spammy messages' }).expect(200);
    const login = await api().post('/api/auth/login').send({ identifier: target.data.email, password: target.data.password }).expect(200);
    await api().get('/api/discovery/search').set('Authorization', `Bearer ${login.body.accessToken}`).expect(200);
    expect((await api().get('/api/discovery/search').set(viewer.auth)).body.total).toBe(0);
  });

  test('admin delete scrubs PII but keeps moderation history', async () => {
    const m = await createMember();
    const a = await adminSession();
    const id = await userIdOf(m);
    await api().post(`/api/admin/users/${id}/delete`).set(a.auth).send({ reason: 'Underage user confirmed' }).expect(200);
    const u = await User.findById(id).lean();
    expect(u.status).toBe('deleted');
    expect(u.email).not.toBe(m.data.email);
    expect(await MatrimonialProfile.countDocuments({ user: id })).toBe(0);
    const detail = await api().get(`/api/admin/users/${id}`).set(a.auth).expect(200);
    expect(detail.body.history[0].action).toBe('delete');
  });

  test('opening a member record is itself audited', async () => {
    const m = await createMember();
    const a = await adminSession();
    const id = await userIdOf(m);
    const res = await api().get(`/api/admin/users/${id}`).set(a.auth).expect(200);
    expect(res.body.profile.profileCode).toBe(m.profileCode);
    expect(await AuditLog.countDocuments({ action: 'user.view', targetId: id })).toBe(1);
  });

  test('search by name, email, mobile digits and profile code', async () => {
    const m = await createMember({ user: { fullName: 'Zebulon Unique' } });
    await createMember();
    const a = await adminSession();
    const q = async (term) => (await api().get('/api/admin/users').query({ q: term }).set(a.auth)).body.items.map((i) => i.fullName);
    expect(await q('zebulon')).toEqual(['Zebulon Unique']);
    expect(await q(m.data.email)).toEqual(['Zebulon Unique']);
    expect(await q(m.data.mobile.slice(-6))).toEqual(['Zebulon Unique']);
    expect(await q(m.profileCode)).toEqual(['Zebulon Unique']);
    expect(await q('.*')).toEqual([]); // regex input is escaped
  });
});

describe('admin team management', () => {
  test('super admin creates admins; cannot change self; last super admin is protected', async () => {
    const a = await adminSession();
    const created = await api()
      .post('/api/admin/admins')
      .set(a.auth)
      .send({ name: 'Mod One', email: 'mod1@kn.test', role: 'moderator', password: 'ModPass12345' })
      .expect(201);
    await api().post('/api/admin/admins').set(a.auth).send({ name: 'Weak', email: 'w@kn.test', role: 'moderator', password: 'short' }).expect(422);
    await api().patch(`/api/admin/admins/${a.admin.id}`).set(a.auth).send({ role: 'moderator' }).expect(409);

    const b = await adminSession();
    await api().patch(`/api/admin/admins/${a.admin.id}`).set(b.auth).send({ status: 'disabled' }).expect(200);
    await api().get('/api/admin/stats').set(a.auth).expect(401); // disabled admin's token stops working
    // b is now the only active super admin
    const c = await api().post('/api/admin/admins').set(b.auth).send({ name: 'Cee', email: 'c@kn.test', role: 'moderator', password: 'ModPass12345' }).expect(201);
    expect(c.body.admin.role).toBe('moderator');
    expect(created.body.admin.permissions).toContain('users:ban');
  });

  test('audit log is append-only', async () => {
    const a = await adminSession();
    const entry = await AuditLog.findOne({ action: 'admin.login', actor: a.admin.id });
    await expect(AuditLog.updateOne({ _id: entry._id }, { $set: { reason: 'tampered' } })).rejects.toThrow(/append-only/);
    await expect(AuditLog.deleteOne({ _id: entry._id })).rejects.toThrow(/append-only/);
    entry.reason = 'tampered';
    await expect(entry.save()).rejects.toThrow(/append-only/);
  });
});

describe('dashboard stats', () => {
  test('counts members by status and fills a 14-day registration series', async () => {
    await createMember();
    const m2 = await createMember();
    const a = await adminSession();
    await api().post(`/api/admin/users/${await userIdOf(m2)}/moderate`).set(a.auth).send({ action: 'suspend', reason: 'Testing stats' });
    const s = await api().get('/api/admin/stats').set(a.auth).expect(200);
    expect(s.body.users).toMatchObject({ total: 2, active: 1, suspended: 1, newLast7Days: 2 });
    expect(s.body.registrations).toHaveLength(14);
    expect(s.body.registrations.at(-1).count).toBe(2);
    expect(s.body.reports).toEqual({ open: 0 });
  });
});

describe('simple profile IDs and member filters', () => {
  test('profile IDs are sequential KN001, KN002 … and lookups are case-insensitive', async () => {
    const a = await createMember({ user: { gender: 'female' } });
    const b = await createMember({ user: { gender: 'male' } });
    expect(a.profileCode).toBe('KN001');
    expect(b.profileCode).toBe('KN002');
    await api().get('/api/profiles/kn001').set(b.auth).expect(200);
    await api().get('/api/profiles/KN1').set(b.auth).expect(422);
  });

  test('admin can filter members by brides/grooms and join date', async () => {
    const bride = await createMember({ user: { gender: 'female', fullName: 'Bride One' } });
    await createMember({ user: { gender: 'male', fullName: 'Groom One' } });
    const old = await createMember({ user: { gender: 'female', fullName: 'Bride Old' } });
    await User.collection.updateOne({ email: old.data.email }, { $set: { createdAt: new Date('2025-01-15T10:00:00Z') } }); // bypass immutable timestamps
    const a = await adminSession();
    const names = async (qs) => (await api().get(`/api/admin/users?${qs}`).set(a.auth).expect(200)).body.items.map((i) => i.fullName).sort();
    expect(await names('gender=female')).toEqual(['Bride Old', 'Bride One']);
    expect(await names('gender=male')).toEqual(['Groom One']);
    expect(await names('gender=female&from=2025-01-01&to=2025-01-31')).toEqual(['Bride Old']);
    const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
    expect(await names(`from=${today}`)).toEqual(['Bride One', 'Groom One']);
    expect(await names(`q=${bride.profileCode}`)).toEqual(['Bride One']);
    await api().get('/api/admin/users?from=01-01-2025').set(a.auth).expect(422);
  });
});

describe('admin password reset for members', () => {
  test('generates a one-time temporary password, signs the member out, forces a change, audited without the password', async () => {
    const m = await createMember();
    const a = await adminSession('support_agent');
    const id = await userIdOf(m);
    await new Promise((r) => setTimeout(r, 1100)); // member logged in earlier, not in the same second as the reset
    await api().post(`/api/admin/users/${id}/reset-password`).set(a.auth).send({}).expect(422); // reason required
    const r = await api().post(`/api/admin/users/${id}/reset-password`).set(a.auth).send({ reason: 'Member forgot password, verified by phone' }).expect(200);
    const temp = r.body.temporaryPassword;
    expect(temp).toMatch(/^[A-Za-z]{4}-\d{4}-[A-Za-z]{4}$/);

    await api().get('/api/auth/me').set(m.auth).expect(401); // old session no longer valid
    await api().post('/api/auth/login').send({ identifier: m.data.email, password: m.data.password }).expect(401);
    const login = await api().post('/api/auth/login').send({ identifier: m.data.email, password: temp }).expect(200);
    expect(login.body.user.mustChangePassword).toBe(true);

    const auth = { Authorization: `Bearer ${login.body.accessToken}` };
    await api().post('/api/account/change-password').set(auth).send({ currentPassword: temp, newPassword: 'MyNewPass123' }).expect(200);
    expect((await User.findById(id)).mustChangePassword).toBe(false);

    const log = await AuditLog.findOne({ action: 'user.password_reset', targetId: id }).lean();
    expect(log.reason).toMatch(/forgot/);
    expect(JSON.stringify(log)).not.toContain(temp);
  });

  test('admin can type the password; weak ones rejected; moderators lack permission', async () => {
    const m = await createMember();
    const id = await userIdOf(m);
    const s = await adminSession();
    await api().post(`/api/admin/users/${id}/reset-password`).set(s.auth).send({ reason: 'Requested reset', password: 'short' }).expect(422);
    const r = await api().post(`/api/admin/users/${id}/reset-password`).set(s.auth).send({ reason: 'Requested reset', password: 'Chosen2026pw' }).expect(200);
    expect(r.body).toEqual({ temporaryPassword: 'Chosen2026pw', generated: false });
    const mod = await adminSession('moderator');
    await api().post(`/api/admin/users/${id}/reset-password`).set(mod.auth).send({ reason: 'Trying it' }).expect(403);
  });
});

describe('assisted registration and banned-account tracking', () => {
  test('admin creates a member: active, temporary password, must change it, audited, not verified', async () => {
    const { registration } = require('./helpers');
    const a = await adminSession('support_agent');
    const d = registration({ gender: 'male', physicalStatus: 'normal' });
    delete d.password;
    delete d.acceptTerms;
    const r = await api().post('/api/admin/users').set(a.auth).send(d).expect(201);
    expect(r.body.profileCode).toMatch(/^KN\d{3,}$/);
    const login = await api().post('/api/auth/login').send({ identifier: d.email, password: r.body.temporaryPassword }).expect(200);
    expect(login.body.user).toMatchObject({ mustChangePassword: true, emailVerified: false, mobileVerified: false });
    expect(await AuditLog.countDocuments({ action: 'user.create' })).toBe(1);
    await api().post('/api/admin/users').set(a.auth).send(d).expect(409); // duplicate
    const mod = await adminSession('moderator');
    await api().post('/api/admin/users').set(mod.auth).send({ ...d, email: 'x@y.com' }).expect(403);
  });

  test('banned email/mobile cannot register again; attempts are tracked; restore lifts the block', async () => {
    const { registration } = require('./helpers');
    const m = await createMember();
    const a = await adminSession();
    const id = await userIdOf(m);
    await api().post(`/api/admin/users/${id}/moderate`).set(a.auth).send({ action: 'ban', reason: 'Romance scam confirmed' }).expect(200);

    // same mobile, new email -> blocked; same email, new mobile -> blocked
    const r1 = await api().post('/api/auth/register').send(registration({ mobile: m.data.mobile })).expect(403);
    expect(r1.body.error.code).toBe('REGISTRATION_BLOCKED');
    await api().post('/api/auth/register').send(registration({ email: m.data.email.toUpperCase() })).expect(403);
    const d = registration({ email: m.data.email });
    delete d.password; delete d.acceptTerms;
    await api().post('/api/admin/users').set(a.auth).send(d).expect(403); // staff can't bypass either

    const list = await api().get('/api/admin/banned').set(a.auth).expect(200);
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0]).toMatchObject({ profileCode: m.profileCode, reason: 'Romance scam confirmed', attempts: 3 });
    const detail = await api().get(`/api/admin/users/${id}`).set(a.auth).expect(200);
    expect(detail.body.ban.attempts).toBe(3);

    // raw identifiers are never stored
    const { BannedIdentifier } = require('../src/models');
    expect(JSON.stringify(await BannedIdentifier.find().lean())).not.toContain(m.data.email);

    await api().post(`/api/admin/users/${id}/moderate`).set(a.auth).send({ action: 'restore', reason: 'Appeal accepted' }).expect(200);
    expect((await api().get('/api/admin/banned').set(a.auth)).body.items).toHaveLength(0);
  });

  test('ban block survives deleting the banned account', async () => {
    const { registration } = require('./helpers');
    const m = await createMember();
    const a = await adminSession();
    const id = await userIdOf(m);
    await api().post(`/api/admin/users/${id}/moderate`).set(a.auth).send({ action: 'ban', reason: 'Fake identity' }).expect(200);
    await api().post(`/api/admin/users/${id}/delete`).set(a.auth).send({ reason: 'Remove fake profile' }).expect(200);
    await api().post('/api/auth/register').send(registration({ email: m.data.email })).expect(403);
  });
});

describe('member activity for admins', () => {
  test('interests sent/received, contacts unlocked and calls appear on the member record and dashboard', async () => {
    const { createMember: cm } = require('./helpers');
    const bride = await cm({ user: { gender: 'female' } });
    const groom = await cm({ user: { gender: 'male' } });
    const sent = await api().post(`/api/interests/to/${bride.profileCode}`).set(groom.auth).send({}).expect(201);
    await api().post(`/api/contacts/${bride.profileCode}/call`).set(groom.auth).expect(403); // not connected yet
    await api().post(`/api/interests/${sent.body.id}/respond`).set(bride.auth).send({ action: 'accept' }).expect(200);
    await api().post(`/api/contacts/${bride.profileCode}/call`).set(groom.auth).expect(204);
    await api().post(`/api/contacts/${bride.profileCode}/call`).set(groom.auth).expect(204); // within a minute: counted once

    const { auth: admin } = await adminSession();
    const detail = await api().get(`/api/admin/users/${await userIdOf(groom)}`).set(admin).expect(200);
    expect(detail.body.activity).toMatchObject({ interestsSent: { total: 1, accepted: 1 }, interestsReceived: { total: 0 }, contactsUnlocked: 1, callsMade: 1, callsReceived: 0 });
    expect(detail.body.activity.connections[0].member.profileCode).toBe(bride.profileCode);
    expect(detail.body.activity.recentCalls[0]).toMatchObject({ direction: 'outgoing' });

    const stats = await api().get('/api/admin/stats').set(admin).expect(200);
    expect(stats.body.engagement).toMatchObject({ interestsSent: 1, contactsUnlocked: 1, calls: 1 });
  });
});

describe('manual verification (yellow / blue / green)', () => {
  test('admins move a member through the stages; members and others only see the stage', async () => {
    const { createMember: cm } = require('./helpers');
    const bride = await cm({ user: { gender: 'female' } });
    const groom = await cm({ user: { gender: 'male' } });
    const id = await userIdOf(bride);
    const { auth: vm } = await adminSession('verification_manager');
    const { auth: mod } = await adminSession('moderator');
    const none = { contact: false, photo: false, details: false, consent: false };

    await api().post(`/api/admin/users/${id}/verification`).set(mod).send({ checks: none }).expect(403); // moderators can't verify
    let r = await api().post(`/api/admin/users/${id}/verification`).set(vm).send({ started: true, checks: none, note: 'Called father, call back Monday' }).expect(200);
    expect(r.body.verification.stage).toBe('in_progress');
    await api().post(`/api/admin/users/${id}/verification`).set(vm).send({ checks: { ...none, consent: true } }).expect(422); // green needs blue first
    r = await api().post(`/api/admin/users/${id}/verification`).set(vm).send({ checks: { contact: true, photo: true, details: true, consent: false } }).expect(200);
    expect(r.body.verification.stage).toBe('details_verified');

    let view = await api().get(`/api/profiles/${bride.profileCode}`).set(groom.auth).expect(200);
    expect(view.body.profile.verificationStage).toBe('details_verified');
    expect(JSON.stringify(view.body)).not.toContain('call back Monday');
    const search = await api().get('/api/discovery/search?verifiedOnly=true').set(groom.auth).expect(200);
    expect(search.body.items.map((i) => i.profileCode)).toEqual([bride.profileCode]);

    r = await api().post(`/api/admin/users/${id}/verification`).set(vm).send({ checks: { contact: true, photo: true, details: true, consent: true } }).expect(200);
    expect(r.body.verification.stage).toBe('consent_verified');
    expect(r.body.verification.history).toHaveLength(3);

    // member edits details afterwards -> flagged for re-review (badge kept)
    await api().put('/api/profile/me/personal').set(bride.auth).send(require('./helpers').personal({ occupation: 'Doctor' })).expect(200);
    const own = await api().get('/api/profile/me').set(bride.auth).expect(200);
    expect(own.body.profile.verification).toEqual({ stage: 'consent_verified', checks: { contact: true, photo: true, details: true, consent: true }, request: null });
    const list = await api().get('/api/admin/users?verification=review_needed').set(vm).expect(200);
    expect(list.body.items.map((u) => u.id)).toEqual([id]);

    const stats = await api().get('/api/admin/stats').set(vm).expect(200);
    expect(stats.body.verifications).toMatchObject({ consentVerified: 1, reviewNeeded: 1 });
  });

  test('a member requests verification with the bride/groom number; only contact-access admins see it', async () => {
    const { createMember: cm } = require('./helpers');
    const m = await cm();
    const id = await userIdOf(m);
    await api().post('/api/profile/me/verification-request').set(m.auth).send({ managedBy: 'parent', candidateMobile: '12' }).expect(422);
    const r = await api().post('/api/profile/me/verification-request').set(m.auth).send({ managedBy: 'parent', candidateMobile: '9876501234', bestTime: 'After 7 pm' }).expect(200);
    expect(r.body.profile.verification.request).toMatchObject({ managedBy: 'parent', candidateMobile: '+919876501234', bestTime: 'After 7 pm' });
    const { auth: vm } = await adminSession('verification_manager');
    const { auth: mod } = await adminSession('moderator');
    const list = await api().get('/api/admin/users?verification=requested').set(vm).expect(200);
    expect(list.body.items.map((u) => u.id)).toEqual([id]);
    expect((await api().get(`/api/admin/users/${id}`).set(vm).expect(200)).body.verification.request.candidateMobile).toBe('+919876501234');
    expect((await api().get(`/api/admin/users/${id}`).set(mod).expect(200)).body.verification.request.candidateMobile).not.toContain('9876501234');
    expect((await api().get('/api/admin/stats').set(vm).expect(200)).body.verifications.requested).toBe(1);
  });
});

describe('admin edits a member', () => {
  test('support agents correct contact and name; contacts become unverified; moderators cannot; audited without values', async () => {
    const m = await createMember();
    const other = await createMember();
    const id = await userIdOf(m);
    const { auth: sa } = await adminSession('support_agent');
    const { auth: mod } = await adminSession('moderator');
    await api().patch(`/api/admin/users/${id}`).set(mod).send({ reason: 'Typo in name', fullName: 'New Name' }).expect(403);
    await api().patch(`/api/admin/users/${id}`).set(sa).send({ reason: 'Member called', mobile: other.data.mobile }).expect(409);
    const r = await api().patch(`/api/admin/users/${id}`).set(sa).send({ reason: 'Member called to fix details', fullName: 'Kavya Raman', displayName: 'Kavya R', mobile: '9000011111', city: 'Madurai' }).expect(200);
    expect(r.body.changed).toEqual(expect.arrayContaining(['fullName', 'mobile', 'city', 'displayName']));
    const u = await User.findById(id);
    expect(u).toMatchObject({ fullName: 'Kavya Raman', mobile: '+919000011111' });
    expect(u.mobileVerifiedAt).toBeUndefined();
    const p = await MatrimonialProfile.findOne({ user: id });
    expect(p).toMatchObject({ displayName: 'Kavya R', city: 'Madurai', cityKey: 'madurai' });
    expect(p.badges.mobile).toBe(false);
    const log = await AuditLog.findOne({ action: 'user.edit' }).lean();
    expect(JSON.stringify(log)).not.toContain('9000011111');
    await api().patch(`/api/admin/users/${id}`).set(sa).send({ reason: 'No-op edit here', fullName: 'Kavya Raman' }).expect(400);
  });
});
