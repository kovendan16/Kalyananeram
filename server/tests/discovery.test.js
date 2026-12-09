const { api, setupDb, createMember, dobForAge } = require('./helpers');
const { score } = require('../src/services/matching.service');

setupDb();

describe('discovery search', () => {
  test('shows opposite-gender, published, active profiles only - never self', async () => {
    const viewer = await createMember({ user: { gender: 'male' }, prefs: { ageMin: 20, ageMax: 40 } });
    const bride = await createMember({ user: { gender: 'female' } });
    await createMember({ user: { gender: 'male' } }); // same gender: excluded
    const hidden = await createMember({ user: { gender: 'female' } });
    await api().patch('/api/profile/me/visibility').set(hidden.auth).send({ hiddenFromDiscovery: true });
    const deactivated = await createMember({ user: { gender: 'female' } });
    await api().post('/api/account/deactivate').set(deactivated.auth).send({ password: deactivated.data.password });

    const res = await api().get('/api/discovery/search').set(viewer.auth).expect(200);
    expect(res.body.items.map((i) => i.profileCode)).toEqual([bride.profileCode]);
    expect(res.body.total).toBe(1);
  });

  test('filters by age, religion, community, city and mother tongue', async () => {
    const viewer = await createMember({ user: { gender: 'male' } });
    const young = await createMember({ user: { gender: 'female', dob: dobForAge(24) }, profile: { community: 'Iyer', city: 'Madurai' } });
    const older = await createMember({ user: { gender: 'female', dob: dobForAge(33) }, profile: { religion: 'Christian', motherTongue: 'Malayalam' } });

    const codes = async (qs) => (await api().get(`/api/discovery/search?${qs}`).set(viewer.auth).expect(200)).body.items.map((i) => i.profileCode);

    expect(await codes('ageMin=22&ageMax=26')).toEqual([young.profileCode]);
    expect(await codes('ageMin=30')).toEqual([older.profileCode]);
    expect(await codes('religion=Christian')).toEqual([older.profileCode]);
    expect(await codes('community=iyer')).toEqual([young.profileCode]);
    expect(await codes('city=MADURAI')).toEqual([young.profileCode]);
    expect(await codes('motherTongue=Malayalam,Telugu')).toEqual([older.profileCode]);
    expect((await codes('religion=Hindu,Christian&sort=recent')).sort()).toEqual([young.profileCode, older.profileCode].sort());
    expect(await codes('verifiedOnly=true')).toEqual([]); // no identity verification yet (Phase 2)
    expect(await codes('withPhoto=true')).toEqual([]);
  });

  test('near me, horoscope available, and each card shows my saved / interest state', async () => {
    const viewer = await createMember({ user: { gender: 'male' } }); // Chennai
    const local = await createMember({ user: { gender: 'female' } }); // Chennai
    const far = await createMember({ user: { gender: 'female' }, profile: { city: 'Madurai' } });
    const codes = async (qs) => (await api().get(`/api/discovery/search?${qs}`).set(viewer.auth).expect(200)).body.items.map((i) => i.profileCode);
    expect(await codes('nearMe=true')).toEqual([local.profileCode]);

    expect(await codes('withHoroscope=true')).toEqual([]);
    await api().put('/api/profile/me/horoscope').set(far.auth).send({ rasi: 'mesham', visibility: 'members' }).expect(200);
    expect(await codes('withHoroscope=true')).toEqual([far.profileCode]);

    await api().put(`/api/shortlist/${local.profileCode}`).set(viewer.auth).expect(200);
    await api().post(`/api/interests/to/${far.profileCode}`).set(viewer.auth).send({}).expect(201);
    const items = (await api().get('/api/discovery/search').set(viewer.auth).expect(200)).body.items;
    const by = Object.fromEntries(items.map((i) => [i.profileCode, i.viewer]));
    expect(by[local.profileCode]).toEqual({ saved: true, interest: 'none' });
    expect(by[far.profileCode]).toEqual({ saved: false, interest: 'sent' });
  });

  test('rejects invalid filters and operator injection', async () => {
    const viewer = await createMember({ user: { gender: 'male' } });
    await api().get('/api/discovery/search?religion=Martian').set(viewer.auth).expect(422);
    await api().get('/api/discovery/search?ageMin=40&ageMax=20').set(viewer.auth).expect(422);
    await api().get('/api/discovery/search?limit=1000').set(viewer.auth).expect(422);
    // Express 5's simple query parser keeps "community[$ne]" as a literal key; zod strips it, so it's a no-op.
    const injected = await api().get('/api/discovery/search?community[$ne]=x&religion[$gt]=').set(viewer.auth).expect(200);
    expect(injected.body.total).toBe(0);
  });

  test('cards never contain contact info', async () => {
    const viewer = await createMember({ user: { gender: 'male' } });
    const bride = await createMember({ user: { gender: 'female' } });
    const res = await api().get('/api/discovery/search').set(viewer.auth).expect(200);
    const s = JSON.stringify(res.body);
    expect(s).not.toContain(bride.data.email);
    for (const card of res.body.items) {
      for (const key of ['email', 'mobile', 'dob', 'user', '_id', 'fullName']) expect(card).not.toHaveProperty(key);
      expect(Object.values(card.badges).every((v) => typeof v === 'boolean')).toBe(true);
    }
  });

  test('paginates', async () => {
    const viewer = await createMember({ user: { gender: 'male' } });
    for (let i = 0; i < 5; i += 1) await createMember({ user: { gender: 'female' } });
    const p1 = await api().get('/api/discovery/search?limit=2&page=1&sort=recent').set(viewer.auth).expect(200);
    const p3 = await api().get('/api/discovery/search?limit=2&page=3&sort=recent').set(viewer.auth).expect(200);
    expect(p1.body.items).toHaveLength(2);
    expect(p1.body.hasMore).toBe(true);
    expect(p3.body.items).toHaveLength(1);
    expect(p3.body.hasMore).toBe(false);
  });
});

describe('dashboard stats', () => {
  test('counts matches, new matches this week and profile views (no viewer identities)', async () => {
    const me = await createMember({ user: { gender: 'female' } });
    const g1 = await createMember({ user: { gender: 'male' } });
    await createMember({ user: { gender: 'male' } });
    await api().get(`/api/profiles/${me.profileCode}`).set(g1.auth).expect(200);
    await api().get(`/api/profiles/${me.profileCode}`).set(g1.auth).expect(200); // same viewer twice = 1 viewer
    const s = await api().get('/api/discovery/stats').set(me.auth).expect(200);
    expect(s.body).toMatchObject({ matches: 2, newMatchesThisWeek: 2, viewsThisWeek: 1, viewsTotal: 1, hiddenByMustHaves: 0 });
  });
});

describe('similar profiles', () => {
  test('returns other profiles of the same gender as the viewed profile, never the profile itself or the viewer', async () => {
    const viewer = await createMember({ user: { gender: 'male' } });
    const a = await createMember({ user: { gender: 'female' } });
    const b = await createMember({ user: { gender: 'female' } });
    await createMember({ user: { gender: 'male' } });
    const r = await api().get(`/api/profiles/${a.profileCode}/similar`).set(viewer.auth).expect(200);
    expect(r.body.items.map((i) => i.profileCode)).toEqual([b.profileCode]);
    const view = await api().get(`/api/profiles/${a.profileCode}`).set(viewer.auth).expect(200);
    expect(view.body.profile.preferenceCount).toBeGreaterThanOrEqual(1);
  });
});

describe('recommendations and matching', () => {
  test('ranks better mutual matches first', async () => {
    const viewer = await createMember({
      user: { gender: 'male', dob: dobForAge(30) },
      prefs: { ageMin: 24, ageMax: 30, religions: ['Hindu'], motherTongues: ['Tamil'] },
    });
    const good = await createMember({ user: { gender: 'female', dob: dobForAge(27) }, prefs: { ageMin: 27, ageMax: 33 } });
    const weak = await createMember({
      user: { gender: 'female', dob: dobForAge(29) },
      profile: { motherTongue: 'Hindi', religion: 'Jain' },
      prefs: { ageMin: 40, ageMax: 50, religions: ['Jain'] },
    });
    const res = await api().get('/api/discovery/recommended').set(viewer.auth).expect(200);
    const codes = res.body.items.map((i) => i.profileCode);
    expect(codes).toEqual([good.profileCode, weak.profileCode]);
    expect(res.body.items[0].matchPercent).toBeGreaterThan(res.body.items[1].matchPercent);
    expect(res.body.items[0].matchedOn).toEqual(expect.arrayContaining(['Age', 'Religion', 'Mother tongue']));
  });

  test('score treats empty preferences as no preference', () => {
    const candidate = { dob: new Date(`${dobForAge(28)}T00:00:00Z`), religion: 'Hindu', heightCm: 165 };
    const open = score({ ageMin: 18, ageMax: 80 }, candidate);
    expect(open.score).toBe(100);
    const strict = score({ ageMin: 18, ageMax: 80, religions: ['Muslim'], heightMinCm: 170 }, candidate);
    expect(strict.score).toBeLessThan(100);
  });
});

describe('advanced search', () => {
  test('by name, profile ID, star, rasi and dosham (shared horoscopes only)', async () => {
    const viewer = await createMember({ user: { gender: 'male' } });
    const a = await createMember({ user: { gender: 'female' }, profile: { displayName: 'Meenakshi Sundaram' } });
    const b = await createMember({ user: { gender: 'female' }, profile: { displayName: 'Priya Raman' } });
    const c = await createMember({ user: { gender: 'female' }, profile: { displayName: 'Kavitha Raman' } });
    const sameGender = await createMember({ user: { gender: 'male' }, profile: { displayName: 'Meenakshi Male' } });
    await api().put('/api/profile/me/horoscope').set(a.auth).send({ rasi: 'mesham', nakshatra: 'rohini', dosham: 'none', visibility: 'members' }).expect(200);
    await api().put('/api/profile/me/horoscope').set(c.auth).send({ rasi: 'mesham', nakshatra: 'rohini', visibility: 'connections' }).expect(200);

    const codes = async (qs) => (await api().get(`/api/discovery/search?mustHaves=false&${qs}`).set(viewer.auth).expect(200)).body.items.map((i) => i.profileCode);
    expect(await codes('name=meenak')).toEqual([a.profileCode]);
    expect((await codes('name=raman')).sort()).toEqual([b.profileCode, c.profileCode].sort());
    expect(await codes(`profileId=${b.profileCode.toLowerCase()}`)).toEqual([b.profileCode]);
    expect(await codes(`profileId=${sameGender.profileCode}`)).toEqual([]); // never same gender
    expect(await codes('nakshatra=rohini')).toEqual([a.profileCode]); // c shares horoscope with connections only
    expect(await codes('rasi=mesham&dosham=none')).toEqual([a.profileCode]);
    await api().get('/api/discovery/search?profileId=12345').set(viewer.auth).expect(422);
    await api().get('/api/discovery/search?rasi=pluto').set(viewer.auth).expect(422);
    await api().get('/api/discovery/search?name=(.*)').set(viewer.auth).expect(200); // treated as plain text
  });
});
