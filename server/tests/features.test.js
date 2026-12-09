const bcrypt = require('bcryptjs');
const { api, setupDb, createMember, imageBuffer, dobForAge } = require('./helpers');
const { Admin, UserReport, User, MatrimonialProfile } = require('../src/models');

setupDb();

async function superAdmin() {
  await Admin.create({ name: 'Root', email: 'root@kn.test', role: 'super_admin', passwordHash: await bcrypt.hash('AdminPass123', 4) });
  const r = await api().post('/api/admin/auth/login').send({ email: 'root@kn.test', password: 'AdminPass123' }).expect(200);
  return { Authorization: `Bearer ${r.body.accessToken}` };
}

describe('monthly income, lifestyle and must-have preferences', () => {
  test('profile stores monthly income, smoking and drinking; annual income is gone', async () => {
    const m = await createMember({ profile: { monthlyIncome: '75k_1l', smoking: 'no', drinking: 'occasionally' } });
    const me = await api().get('/api/profile/me').set(m.auth).expect(200);
    expect(me.body.profile).toMatchObject({ monthlyIncome: '75k_1l', smoking: 'no', drinking: 'occasionally' });
    expect(me.body.profile.annualIncome).toBeUndefined();
    const { personal } = require('./helpers');
    await api().put('/api/profile/me/personal').set(m.auth).send(personal({ annualIncome: '6l_10l' })).expect(200); // unknown key ignored
    await api().put('/api/profile/me/personal').set(m.auth).send(personal({ smoking: 'sometimes' })).expect(422);
  });

  test('must-have preferences exclude candidates; nice-to-haves only rank them', async () => {
    const viewer = await createMember({
      user: { gender: 'male' },
      prefs: { ageMin: 20, ageMax: 40, smoking: ['no'], drinking: ['no'], minMonthlyIncome: '50k_75k', mandatory: ['smoking', 'income'] },
    });
    const ideal = await createMember({ user: { gender: 'female' }, profile: { smoking: 'no', drinking: 'no', monthlyIncome: '75k_1l' } });
    const drinks = await createMember({ user: { gender: 'female' }, profile: { smoking: 'no', drinking: 'yes', monthlyIncome: '1l_2l' } });
    await createMember({ user: { gender: 'female' }, profile: { smoking: 'yes', drinking: 'no', monthlyIncome: '1l_2l' } }); // fails must-have smoking
    await createMember({ user: { gender: 'female' }, profile: { smoking: 'no', drinking: 'no', monthlyIncome: '25k_50k' } }); // fails must-have income
    await createMember({ user: { gender: 'female' }, profile: { smoking: 'no', drinking: 'no', monthlyIncome: 'prefer_not_to_say' } }); // undisclosed fails a must-have

    const rec = await api().get('/api/discovery/recommended').set(viewer.auth).expect(200);
    expect(rec.body.items.map((i) => i.profileCode)).toEqual([ideal.profileCode, drinks.profileCode]); // drinking is nice-to-have: ranked lower
    expect(rec.body.items[0].matchPercent).toBeGreaterThan(rec.body.items[1].matchPercent);

    const all = await api().get('/api/discovery/search?mustHaves=false').set(viewer.auth).expect(200);
    expect(all.body.total).toBe(5);
    const filtered = await api().get('/api/discovery/search?smoking=no&drinking=no&minIncome=50k_75k&mustHaves=false').set(viewer.auth).expect(200);
    expect(filtered.body.items.map((i) => i.profileCode)).toEqual([ideal.profileCode]);
  });

  test('preferences validate new fields', async () => {
    const m = await createMember();
    await api().put('/api/profile/me/preferences').set(m.auth).send({ ageMin: 25, ageMax: 30, mandatory: ['horoscope'] }).expect(422);
    await api().put('/api/profile/me/preferences').set(m.auth).send({ ageMin: 25, ageMax: 30, minMonthlyIncome: 'prefer_not_to_say' }).expect(422);
    const ok = await api().put('/api/profile/me/preferences').set(m.auth).send({ ageMin: 25, ageMax: 30, minMonthlyIncome: null, mandatory: ['age'] }).expect(200);
    expect(ok.body.preferences.mandatory).toEqual(['age']);
  });
});

describe('photo limit', () => {
  test('members can upload at most 5 photos', async () => {
    const m = await createMember();
    for (let i = 0; i < 5; i += 1) await api().post('/api/photos').set(m.auth).attach('photo', await imageBuffer('png', 300 + i), `${i}.png`).expect(201);
    const sixth = await api().post('/api/photos').set(m.auth).attach('photo', await imageBuffer(), '6.png').expect(400);
    expect(sixth.body.error.code).toBe('PHOTO_LIMIT');
  });
});

describe('public showcase', () => {
  test('published members appear by default (opted-out ones do not), without profile codes or photos', async () => {
    const shown = await createMember({ user: { fullName: 'Kavya Ramesh' }, profile: { displayName: 'Kavya Ramesh' } });
    const hidden = await createMember();
    await api().patch('/api/profile/me/visibility').set(hidden.auth).send({ showInPublicShowcase: false }).expect(200);
    // even a photo visible to all members is never sent to anonymous visitors
    await api().post('/api/photos').set(shown.auth).attach('photo', await imageBuffer(), 'a.png').expect(201);
    const res = await api().get('/api/public/showcase').expect(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].name).toBe('Kavya R');
    expect(res.body.items[0].photo).toBeNull();
    expect(res.body.items[0].gender).toBeDefined(); // client picks the default picture by gender
    const s = JSON.stringify(res.body);
    expect(s).not.toContain(shown.profileCode);
    expect(s).not.toContain(hidden.profileCode);
    expect(s).not.toContain(shown.data.email);
  });
});

describe('reports', () => {
  test('member reports a profile with evidence; duplicates blocked; status visible to reporter only', async () => {
    const reporter = await createMember({ user: { gender: 'male' } });
    const target = await createMember({ user: { gender: 'female' } });

    await api().post('/api/reports').set(reporter.auth).field('profileCode', target.profileCode).field('category', 'nonsense').expect(422);
    await api().post('/api/reports').set(target.auth).field('profileCode', target.profileCode).field('category', 'spam').expect(400); // self

    const r = await api()
      .post('/api/reports')
      .set(reporter.auth)
      .field('profileCode', target.profileCode)
      .field('category', 'fraud_scam')
      .field('description', 'Asked me to send money for a "visa fee".')
      .attach('evidence', await imageBuffer('png', 300), 'chat.png')
      .expect(201);
    expect(r.body.report.reportId).toMatch(/^RPT-[A-Z0-9]{7}$/);
    expect(r.body.report.status).toBe('submitted');

    const dup = await api().post('/api/reports').set(reporter.auth).field('profileCode', target.profileCode).field('category', 'fraud_scam').expect(409);
    expect(dup.body.error.details.reportId).toBe(r.body.report.reportId);
    await api().post('/api/reports').set(reporter.auth).field('profileCode', target.profileCode).field('category', 'harassment').expect(201); // different reason is allowed

    const mine = await api().get('/api/reports/mine').set(reporter.auth).expect(200);
    expect(mine.body.items).toHaveLength(2);
    expect(mine.body.items[0]).not.toHaveProperty('notes');
    // reported member is not told who reported them
    expect((await api().get('/api/reports/mine').set(target.auth)).body.items).toHaveLength(0);
    // reports alone never change the reported account
    expect((await User.findOne({ email: target.data.email })).status).toBe('active');
  });

  test('photo report must reference a photo of the reported member', async () => {
    const reporter = await createMember({ user: { gender: 'male' } });
    const target = await createMember({ user: { gender: 'female' } });
    const other = await createMember({ user: { gender: 'female' } });
    const otherPhoto = (await api().post('/api/photos').set(other.auth).attach('photo', await imageBuffer(), 'o.png')).body.photos[0].id;
    await api().post('/api/reports').set(reporter.auth).field('profileCode', target.profileCode).field('category', 'stolen_photos').field('photoId', otherPhoto).expect(404);
    const own = (await api().post('/api/photos').set(target.auth).attach('photo', await imageBuffer(), 't.png')).body.photos[0].id;
    await api().post('/api/reports').set(reporter.auth).field('profileCode', target.profileCode).field('category', 'stolen_photos').field('photoId', own).expect(201);
  });

  test('admin reviews: list flags repeat reports, evidence needs a signature, moderation resolves the report, photo hide', async () => {
    const target = await createMember({ user: { gender: 'female' } });
    const photoId = (await api().post('/api/photos').set(target.auth).attach('photo', await imageBuffer(), 't.png')).body.photos[0].id;
    for (let i = 0; i < 3; i += 1) {
      const rep = await createMember({ user: { gender: 'male' } });
      const req = api().post('/api/reports').set(rep.auth).field('profileCode', target.profileCode).field('category', 'fake_profile');
      if (i === 0) req.attach('evidence', await imageBuffer('png', 300), 'e.png');
      await req.expect(201);
    }
    const auth = await superAdmin();
    const list = await api().get('/api/admin/reports?open=true').set(auth).expect(200);
    expect(list.body.total).toBe(3);
    expect(list.body.items.every((i) => i.flagged)).toBe(true);
    const stats = await api().get('/api/admin/stats').set(auth).expect(200);
    expect(stats.body.reports.open).toBe(3);

    const withEvidence = list.body.items.find((i) => i.evidenceCount === 1);
    const detail = await api().get(`/api/admin/reports/${withEvidence.id}`).set(auth).expect(200);
    expect(detail.body.signals.distinctReporters).toBe(3);
    expect(detail.body.otherReports).toHaveLength(2);
    const url = detail.body.report.evidence[0].url;
    await api().get(url).expect(200);
    await api().get(url.replace('/api/evidence/', '/api/media/')).expect(403); // a signature is bound to its route

    await api().post(`/api/admin/reports/${withEvidence.id}/notes`).set(auth).send({ note: 'Checking photos against reverse image search' }).expect(200);
    const userId = String((await User.findOne({ email: target.data.email }))._id);
    await api().post(`/api/admin/users/${userId}/moderate`).set(auth).send({ action: 'suspend', reason: 'Confirmed fake profile', reportId: withEvidence.id }).expect(200);
    const after = await UserReport.findById(withEvidence.id).lean();
    expect(after.status).toBe('action_taken');
    expect(after.notes).toHaveLength(1);

    await api().post(`/api/admin/photos/${photoId}/visibility`).set(auth).send({ hidden: true, reason: 'Stolen photo' }).expect(200);
    expect((await MatrimonialProfile.findOne({ user: userId })).hasPhoto).toBe(false);

    const others = list.body.items.filter((i) => i.id !== withEvidence.id);
    await api().post(`/api/admin/reports/${others[0].id}/status`).set(auth).send({ status: 'rejected', resolution: 'No evidence of a policy breach.' }).expect(200);
    await api().post(`/api/admin/reports/${others[0].id}/status`).set(auth).send({ status: 'rejected' }).expect(409);
  });

  test('roles without reports:manage cannot see reports', async () => {
    await Admin.create({ name: 'Sup', email: 'sup@kn.test', role: 'support_agent', passwordHash: await bcrypt.hash('AdminPass123', 4) });
    const r = await api().post('/api/admin/auth/login').send({ email: 'sup@kn.test', password: 'AdminPass123' }).expect(200);
    await api().get('/api/admin/reports').set('Authorization', `Bearer ${r.body.accessToken}`).expect(403);
  });
});

void dobForAge;

describe('showcase key resolution', () => {
  test('signed-in members of the opposite gender can open a showcased profile; others cannot', async () => {
    const { createMember: cm } = require('./helpers');
    const bride = await cm({ user: { gender: 'female' } });
    const groom = await cm({ user: { gender: 'male' } });
    const other = await cm({ user: { gender: 'female' } });
    const list = await api().get('/api/public/showcase').expect(200);
    expect(bride.profileCode).toBeTruthy();
    const key = list.body.items.find((i) => i.gender === 'female').key;
    const ok = await api().get(`/api/showcase/${key}`).set(groom.auth).expect(200);
    expect(ok.body.code).toMatch(/^KN/);
    await api().get(`/api/showcase/${key}`).set(other.auth).expect(404); // same gender
    await api().get(`/api/showcase/${key}`).expect(401); // anonymous
    await api().get('/api/showcase/not-a-key').set(groom.auth).expect(404);
  });
});
