const { api, setupDb, createVerifiedUser, createMember, personal, family, preferences, imageBuffer } = require('./helpers');
const { MatrimonialProfile } = require('../src/models');

setupDb();

describe('profile wizard', () => {
  test('publishes only after personal, family and preferences are complete', async () => {
    const { token } = await createVerifiedUser();
    const auth = { Authorization: `Bearer ${token}` };

    let me = await api().get('/api/profile/me').set(auth).expect(200);
    expect(me.body.profile.isPublished).toBe(false);

    await api().put('/api/profile/me/personal').set(auth).send(personal()).expect(200);
    me = await api().put('/api/profile/me/family').set(auth).send(family()).expect(200);
    expect(me.body.profile.isPublished).toBe(false);
    expect(me.body.profile.completedSteps).toEqual(['personal', 'family']);

    me = await api().put('/api/profile/me/preferences').set(auth).send(preferences()).expect(200);
    expect(me.body.profile.isPublished).toBe(true);
    expect(me.body.profile.completeness).toBeGreaterThan(50);
    expect(me.body.preferences.ageMin).toBe(25);
  });

  test('validates input ranges', async () => {
    const { token } = await createVerifiedUser();
    const auth = { Authorization: `Bearer ${token}` };
    await api().put('/api/profile/me/personal').set(auth).send(personal({ heightCm: 400 })).expect(422);
    await api().put('/api/profile/me/personal').set(auth).send(personal({ religion: 'Martian' })).expect(422);
    const r = await api().put('/api/profile/me/preferences').set(auth).send(preferences({ ageMin: 40, ageMax: 30 })).expect(422);
    expect(r.body.error.details.fields.ageMax).toBeDefined();
  });

  test('date of birth and gender cannot be changed through the profile API', async () => {
    const { token } = await createVerifiedUser({ gender: 'female' });
    const auth = { Authorization: `Bearer ${token}` };
    await api().put('/api/profile/me/personal').set(auth).send({ ...personal(), gender: 'male', dob: '1950-01-01' }).expect(200);
    const p = await MatrimonialProfile.findOne({}).lean();
    expect(p.gender).toBe('female');
    expect(new Date(p.dob).getUTCFullYear()).not.toBe(1950);
  });

  test('browsing requires a published profile', async () => {
    const { token } = await createVerifiedUser();
    const res = await api().get('/api/discovery/search').set('Authorization', `Bearer ${token}`).expect(403);
    expect(res.body.error.code).toBe('PROFILE_INCOMPLETE');
  });
});

describe('public profile view and privacy', () => {
  test('never exposes contact details, dob or internal ids; records the view', async () => {
    const a = await createMember({ user: { gender: 'female' } });
    const b = await createMember({ user: { gender: 'male' } });
    const res = await api().get(`/api/profiles/${a.profileCode}`).set(b.auth).expect(200);
    const body = JSON.stringify(res.body);
    expect(body).not.toContain(a.data.email);
    expect(body).not.toContain(a.data.mobile.slice(-8));
    expect(res.body.profile).not.toHaveProperty('dob');
    expect(res.body.profile).not.toHaveProperty('user');
    expect(res.body.profile).not.toHaveProperty('_id');
    expect(res.body.profile.age).toBe(28);
    expect(res.body.profile.matchPercent).toBeGreaterThanOrEqual(0);
    const { ProfileView } = require('../src/models');
    expect(await ProfileView.countDocuments()).toBe(1);
  });

  test('hidden, deactivated or unknown profiles return 404', async () => {
    const a = await createMember({ user: { gender: 'female' } });
    const b = await createMember({ user: { gender: 'male' } });
    await api().patch('/api/profile/me/visibility').set(a.auth).send({ hiddenFromDiscovery: true }).expect(200);
    await api().get(`/api/profiles/${a.profileCode}`).set(b.auth).expect(404);
    await api().get('/api/profiles/KN99999').set(b.auth).expect(404);
    await api().get('/api/profiles/not-a-code').set(b.auth).expect(422);
    // owner can still see their own hidden profile
    await api().get(`/api/profiles/${a.profileCode}`).set(a.auth).expect(200);
  });
});

describe('photos', () => {
  test('upload strips metadata, first photo becomes primary, completeness rises', async () => {
    const m = await createMember();
    const before = (await api().get('/api/profile/me').set(m.auth)).body.profile.completeness;
    const res = await api().post('/api/photos').set(m.auth).attach('photo', await imageBuffer('jpeg'), 'me.jpg').expect(201);
    expect(res.body.photos).toHaveLength(1);
    expect(res.body.photos[0].isPrimary).toBe(true);
    const img = await api().get(res.body.photos[0].url).expect(200);
    expect(img.headers['content-type']).toBe('image/webp');
    expect(img.body.toString('latin1')).not.toContain('secret-gps');
    const after = (await api().get('/api/profile/me').set(m.auth)).body.profile.completeness;
    expect(after).toBeGreaterThan(before);
  });

  test('rejects non-images even with an image extension', async () => {
    const m = await createMember();
    await api().post('/api/photos').set(m.auth).attach('photo', Buffer.from('<?php echo 1; ?>'.repeat(20)), 'evil.jpg').expect(400);
  });

  test('another user cannot modify or delete my photos (cross-user isolation)', async () => {
    const a = await createMember();
    const b = await createMember();
    const up = await api().post('/api/photos').set(a.auth).attach('photo', await imageBuffer(), 'a.png').expect(201);
    const id = up.body.photos[0].id;
    await api().patch(`/api/photos/${id}`).set(b.auth).send({ visibility: 'connections' }).expect(404);
    await api().delete(`/api/photos/${id}`).set(b.auth).expect(404);
    await api().put(`/api/photos/${id}/file`).set(b.auth).attach('photo', await imageBuffer(), 'x.png').expect(404);
    await api().post('/api/photos/reorder').set(b.auth).send({ ids: [id] }).expect(404);
    const mine = await api().get('/api/photos').set(a.auth).expect(200);
    expect(mine.body.photos[0].visibility).toBe('members');
  });

  test('connections-only photos are locked for non-connected members', async () => {
    const a = await createMember({ user: { gender: 'female' } });
    const b = await createMember({ user: { gender: 'male' } });
    await api().post('/api/photos').set(a.auth).field('visibility', 'connections').attach('photo', await imageBuffer(), 'a.png').expect(201);
    const res = await api().get(`/api/profiles/${a.profileCode}`).set(b.auth).expect(200);
    expect(res.body.profile.photos[0].locked).toBe(true);
    expect(res.body.profile.photos[0].url).toBeUndefined();
    const search = await api().get('/api/discovery/search').set(b.auth).expect(200);
    expect(search.body.items[0].photo.locked).toBe(true);
  });

  test('media URLs require a valid signature', async () => {
    const m = await createMember();
    const up = await api().post('/api/photos').set(m.auth).attach('photo', await imageBuffer(), 'a.png').expect(201);
    const url = up.body.photos[0].url;
    await api().get(url.replace(/sig=[a-f0-9]+/, 'sig=deadbeef')).expect(403);
    await api().get(url.split('?')[0]).expect(403);
  });

  test('deleting the primary photo promotes the next one', async () => {
    const m = await createMember();
    await api().post('/api/photos').set(m.auth).attach('photo', await imageBuffer(), '1.png').expect(201);
    const two = await api().post('/api/photos').set(m.auth).attach('photo', await imageBuffer('png', 500), '2.png').expect(201);
    const [first, second] = two.body.photos;
    const after = await api().delete(`/api/photos/${first.id}`).set(m.auth).expect(200);
    expect(after.body.photos).toHaveLength(1);
    expect(after.body.photos[0].id).toBe(second.id);
    expect(after.body.photos[0].isPrimary).toBe(true);
  });
});

describe('photo visibility by gender', () => {
  test('"members" photos are seen by the opposite gender only; same gender sees the default', async () => {
    const groom = await createMember({ user: { gender: 'male' } });
    const bride = await createMember({ user: { gender: 'female' } });
    const otherGroom = await createMember({ user: { gender: 'male' } });
    await api().post('/api/photos').set(groom.auth).attach('photo', await imageBuffer(), 'g.png').expect(201);

    const byBride = await api().get(`/api/profiles/${groom.profileCode}`).set(bride.auth).expect(200);
    expect(byBride.body.profile.photos[0].locked).toBe(false);
    expect(byBride.body.profile.photos[0].url).toBeDefined();

    // grooms can't open other grooms' profiles at all
    await api().get(`/api/profiles/${groom.profileCode}`).set(otherGroom.auth).expect(404);

    // same-gender members never appear in each other's search either
    const s = await api().get('/api/discovery/search?gender=male').set(otherGroom.auth).expect(200);
    expect(s.body.items.find((i) => i.profileCode === groom.profileCode)).toBeUndefined();
  });
});

describe('saved profiles and "saved profiles only" photos', () => {
  test('a photo set to saved-only is visible only to profiles the owner saved', async () => {
    const groom = await createMember({ user: { gender: 'male' } });
    const brideA = await createMember({ user: { gender: 'female' } });
    const brideB = await createMember({ user: { gender: 'female' } });
    await api().post('/api/photos').set(groom.auth).field('visibility', 'shortlisted').attach('photo', await imageBuffer(), 'g.png').expect(201);

    const before = await api().get(`/api/profiles/${groom.profileCode}`).set(brideA.auth).expect(200);
    expect(before.body.profile.photos[0]).toMatchObject({ locked: true, lockReason: 'shortlisted' });

    await api().put(`/api/shortlist/${brideA.profileCode}`).set(groom.auth).expect(200); // groom saves bride A
    const afterA = await api().get(`/api/profiles/${groom.profileCode}`).set(brideA.auth).expect(200);
    expect(afterA.body.profile.photos[0].locked).toBe(false);
    const cardA = (await api().get('/api/discovery/search').set(brideA.auth)).body.items.find((i) => i.profileCode === groom.profileCode);
    expect(cardA.photo.locked).toBe(false);
    const afterB = await api().get(`/api/profiles/${groom.profileCode}`).set(brideB.auth).expect(200);
    expect(afterB.body.profile.photos[0].locked).toBe(true);

    // saved list + toggle state; can't save same gender or self
    const list = await api().get('/api/shortlist').set(groom.auth).expect(200);
    expect(list.body.items.map((i) => i.profileCode)).toEqual([brideA.profileCode]);
    const view = await api().get(`/api/profiles/${brideA.profileCode}`).set(groom.auth).expect(200);
    expect(view.body.relationship.saved).toBe(true);
    const otherGroom = await createMember({ user: { gender: 'male' } });
    await api().put(`/api/shortlist/${otherGroom.profileCode}`).set(groom.auth).expect(404);
    await api().put(`/api/shortlist/${groom.profileCode}`).set(groom.auth).expect(404);

    await api().delete(`/api/shortlist/${brideA.profileCode}`).set(groom.auth).expect(200);
    const unsaved = await api().get(`/api/profiles/${groom.profileCode}`).set(brideA.auth).expect(200);
    expect(unsaved.body.profile.photos[0].locked).toBe(true);
  });
});

describe('horoscope', () => {
  const chart = { lagna: 1, sun: 5, moon: 2, mars: 8, mercury: 5, jupiter: 9, venus: 6, saturn: 11, rahu: 3, ketu: 9 };

  test('save details + chart, upload image/PDF, birth place; visibility rules', async () => {
    const groom = await createMember({ user: { gender: 'male' }, profile: { birthPlace: 'Madurai' } });
    const bride = await createMember({ user: { gender: 'female' } });
    const otherGroom = await createMember({ user: { gender: 'male' } });

    await api().put('/api/profile/me/horoscope').set(groom.auth).send({ rasi: 'leo', chart }).expect(422);
    await api().put('/api/profile/me/horoscope').set(groom.auth).send({ rasi: 'simmam', chart: { sun: 13 } }).expect(422);
    const saved = await api()
      .put('/api/profile/me/horoscope')
      .set(groom.auth)
      .send({ timeOfBirth: '06:45', rasi: 'rishabam', nakshatra: 'rohini', lagnam: 'mesham', dosham: 'none', chart })
      .expect(200);
    expect(saved.body.profile.horoscope).toMatchObject({ rasi: 'rishabam', nakshatra: 'rohini', chart, visibility: 'members' });
    expect(saved.body.profile.completedSteps).toContain('horoscope');

    // image upload (re-encoded) then replace with a PDF
    await api().post('/api/profile/me/horoscope/document').set(groom.auth).attach('document', await imageBuffer('png', 400), 'jathagam.png').expect(201);
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');
    const up = await api().post('/api/profile/me/horoscope/document').set(groom.auth).attach('document', pdf, 'jathagam.pdf').expect(201);
    expect(up.body.profile.horoscope.document.kind).toBe('pdf');
    await api().post('/api/profile/me/horoscope/document').set(groom.auth).attach('document', Buffer.from('not a file at all, just text'), 'x.pdf').expect(400);

    // bride sees it (with a working signed link); another groom can't even open the profile
    const view = await api().get(`/api/profiles/${groom.profileCode}`).set(bride.auth).expect(200);
    expect(view.body.profile.birthPlace).toBe('Madurai');
    expect(view.body.profile.horoscope).toMatchObject({ locked: false, rasi: 'rishabam', chart });
    expect(view.body.profile.horoscope.visibility).toBeUndefined(); // owner-only setting
    const file = await api().get(view.body.profile.horoscope.document.url).expect(200);
    expect(file.headers['content-type']).toBe('application/pdf');
    const dl = await api().get(view.body.profile.horoscope.document.url + '&dl=1').expect(200);
    expect(dl.headers['content-disposition']).toMatch(/attachment; filename="horoscope.pdf"/);
    expect(view.body.profile.horoscope.dateOfBirth).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await api().get(view.body.profile.horoscope.document.url.replace(/sig=[a-f0-9]+/, 'sig=00')).expect(403);
    await api().get(`/api/profiles/${groom.profileCode}`).set(otherGroom.auth).expect(404);

    // connections-only hides it from the bride (not connected yet)
    await api().put('/api/profile/me/horoscope').set(groom.auth).send({ rasi: 'rishabam', chart, visibility: 'connections' }).expect(200);
    const hidden = await api().get(`/api/profiles/${groom.profileCode}`).set(bride.auth).expect(200);
    expect(hidden.body.profile.horoscope).toEqual({ locked: true });

    // the uploaded document is kept when details are re-saved, and can be removed
    const me = await api().get('/api/profile/me').set(groom.auth).expect(200);
    expect(me.body.profile.horoscope.document.kind).toBe('pdf');
    const del = await api().delete('/api/profile/me/horoscope/document').set(groom.auth).expect(200);
    expect(del.body.profile.horoscope.document).toBeNull();
  });
});

describe('family details', () => {
  test('stores parent names and a sibling list, deriving the counts', async () => {
    const m = await createMember({ user: { gender: 'female' } });
    const body = family({
      fatherName: 'R. Sundaram',
      motherName: 'S. Lakshmi',
      hasSiblings: true,
      siblings: [
        { relation: 'brother', name: 'Arun', age: 30, status: 'married' },
        { relation: 'sister', name: 'Divya', age: 22, status: 'studying' },
      ],
    });
    const r = await api().put('/api/profile/me/family').set(m.auth).send(body).expect(200);
    expect(r.body.profile.family).toMatchObject({ fatherName: 'R. Sundaram', motherName: 'S. Lakshmi', hasSiblings: true, brothers: 1, brothersMarried: 1, sisters: 1, sistersMarried: 0 });
    expect(r.body.profile.family.siblings).toHaveLength(2);

    const none = await api().put('/api/profile/me/family').set(m.auth).send(family({ hasSiblings: false, siblings: [{ relation: 'brother', name: 'X' }] })).expect(200);
    expect(none.body.profile.family).toMatchObject({ hasSiblings: false, brothers: 0, sisters: 0, siblings: [] });

    await api().put('/api/profile/me/family').set(m.auth).send(family({ siblings: [{ relation: 'cousin' }] })).expect(422);
  });
});

describe('date of birth on the profile page', () => {
  test('shown to connections and where the horoscope is shared; hidden otherwise', async () => {
    const bride = await createMember({ user: { gender: 'female' } });
    const groom = await createMember({ user: { gender: 'male' } });
    let v = await api().get(`/api/profiles/${bride.profileCode}`).set(groom.auth).expect(200);
    expect(v.body.profile.dateOfBirth).toBeUndefined();
    expect(v.body.profile.dobLocked).toBe(true);

    await api().put('/api/profile/me/horoscope').set(bride.auth).send({ rasi: 'mesham', visibility: 'members' }).expect(200);
    v = await api().get(`/api/profiles/${bride.profileCode}`).set(groom.auth).expect(200);
    expect(v.body.profile.dateOfBirth).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    await api().put('/api/profile/me/horoscope').set(bride.auth).send({ rasi: 'mesham', visibility: 'connections' }).expect(200);
    v = await api().get(`/api/profiles/${bride.profileCode}`).set(groom.auth).expect(200);
    expect(v.body.profile.dobLocked).toBe(true);

    const sent = await api().post(`/api/interests/to/${bride.profileCode}`).set(groom.auth).send({}).expect(201);
    await api().post(`/api/interests/${sent.body.id}/respond`).set(bride.auth).send({ action: 'accept' }).expect(200);
    v = await api().get(`/api/profiles/${bride.profileCode}`).set(groom.auth).expect(200);
    expect(v.body.profile.dateOfBirth).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
