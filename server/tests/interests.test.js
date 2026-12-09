const { api, setupDb, createMember, imageBuffer } = require('./helpers');

setupDb();

describe('interests, connections and contact sharing', () => {
  test('send -> accept connects both; mobile + Call only after accepting; connections-only photos unlock', async () => {
    const groom = await createMember({ user: { gender: 'male' } });
    const bride = await createMember({ user: { gender: 'female' } });
    await api().post('/api/photos').set(bride.auth).field('visibility', 'connections').attach('photo', await imageBuffer(), 'b.png').expect(201);

    // before: no contact, photo locked
    let view = await api().get(`/api/profiles/${bride.profileCode}`).set(groom.auth).expect(200);
    expect(view.body.contact).toBeNull();
    expect(view.body.relationship.interest.state).toBe('none');
    expect(view.body.profile.photos[0].locked).toBe(true);

    const sent = await api().post(`/api/interests/to/${bride.profileCode}`).set(groom.auth).send({ message: 'Hello!' }).expect(201);
    expect(sent.body.state).toBe('sent');
    await api().post(`/api/interests/to/${bride.profileCode}`).set(groom.auth).send({}).expect(200); // idempotent
    view = await api().get(`/api/profiles/${bride.profileCode}`).set(groom.auth).expect(200);
    expect(view.body.relationship.interest.state).toBe('sent');
    expect(view.body.contact).toBeNull(); // pending is not enough

    // bride sees it in Received; the groom can't accept his own request
    const inbox = await api().get('/api/interests?box=received').set(bride.auth).expect(200);
    expect(inbox.body.items).toHaveLength(1);
    expect(inbox.body.items[0]).toMatchObject({ message: 'Hello!', profile: { profileCode: groom.profileCode } });
    expect((await api().get('/api/interests/counts').set(bride.auth)).body.received).toBe(1);
    const id = inbox.body.items[0].id;
    await api().post(`/api/interests/${id}/respond`).set(groom.auth).send({ action: 'accept' }).expect(404);
    await api().post(`/api/interests/${id}/respond`).set(bride.auth).send({ action: 'accept' }).expect(200);

    // after: both see each other's mobile; photo unlocked; listed under connections
    view = await api().get(`/api/profiles/${bride.profileCode}`).set(groom.auth).expect(200);
    expect(view.body.relationship.interest.state).toBe('connected');
    expect(view.body.contact.mobile).toMatch(/^\+91/);
    expect(view.body.profile.photos[0].locked).toBe(false);
    const back = await api().get(`/api/profiles/${groom.profileCode}`).set(bride.auth).expect(200);
    expect(back.body.contact.mobile).toMatch(/^\+91/);
    const conns = await api().get('/api/interests?box=connections').set(groom.auth).expect(200);
    expect(conns.body.items[0].mobile).toMatch(/^\+91/);
  });

  test('decline, withdraw, mutual interest, and rules', async () => {
    const groom = await createMember({ user: { gender: 'male' } });
    const bride = await createMember({ user: { gender: 'female' } });
    const bride2 = await createMember({ user: { gender: 'female' } });
    const otherGroom = await createMember({ user: { gender: 'male' } });

    await api().post(`/api/interests/to/${otherGroom.profileCode}`).set(groom.auth).send({}).expect(404); // same gender
    await api().post(`/api/interests/to/${groom.profileCode}`).set(groom.auth).send({}).expect(404); // self

    // decline -> can't resend; contact never shared
    const s = await api().post(`/api/interests/to/${bride.profileCode}`).set(groom.auth).send({}).expect(201);
    await api().post(`/api/interests/${s.body.id}/respond`).set(bride.auth).send({ action: 'decline' }).expect(200);
    await api().post(`/api/interests/to/${bride.profileCode}`).set(groom.auth).send({}).expect(409);
    expect((await api().get(`/api/profiles/${bride.profileCode}`).set(groom.auth)).body.contact).toBeNull();

    // withdraw a pending one, then send again
    const w = await api().post(`/api/interests/to/${bride2.profileCode}`).set(groom.auth).send({}).expect(201);
    await api().post(`/api/interests/${w.body.id}/withdraw`).set(bride2.auth).expect(404); // only the sender
    await api().post(`/api/interests/${w.body.id}/withdraw`).set(groom.auth).expect(200);
    await api().post(`/api/interests/to/${bride2.profileCode}`).set(groom.auth).send({}).expect(201);

    // mutual: bride2 "sends" back -> connected immediately
    const m = await api().post(`/api/interests/to/${groom.profileCode}`).set(bride2.auth).send({}).expect(200);
    expect(m.body.state).toBe('connected');
  });
});

describe('notifications', () => {
  test('shortlist, interest and acceptance notify the other member; badges count unread', async () => {
    const { createMember: cm } = require('./helpers');
    const bride = await cm({ user: { gender: 'female' } });
    const groom = await cm({ user: { gender: 'male' } });

    await api().put(`/api/shortlist/${bride.profileCode}`).set(groom.auth).expect(200);
    await api().put(`/api/shortlist/${bride.profileCode}`).set(groom.auth).expect(200); // repeat: no duplicate
    const sent = await api().post(`/api/interests/to/${bride.profileCode}`).set(groom.auth).send({}).expect(201);

    let s = await api().get('/api/notifications/summary').set(bride.auth).expect(200);
    expect(s.body).toMatchObject({ unread: 2, byType: { shortlisted: 1, interest_received: 1 }, interestsPending: 1 });
    const list = await api().get('/api/notifications').set(bride.auth).expect(200);
    expect(list.body.items.map((i) => i.type).sort()).toEqual(['interest_received', 'shortlisted']);
    expect(list.body.items[0].member.profileCode).toBe(groom.profileCode);
    expect(JSON.stringify(list.body)).not.toContain(groom.data.mobile);

    const savedMe = await api().get('/api/shortlist/me').set(bride.auth).expect(200);
    expect(savedMe.body.items.map((i) => i.profileCode)).toEqual([groom.profileCode]);

    await api().post('/api/notifications/read').set(bride.auth).send({ type: 'shortlisted' }).expect(200);
    s = await api().get('/api/notifications/summary').set(bride.auth).expect(200);
    expect(s.body).toMatchObject({ unread: 1, byType: { shortlisted: 0, interest_received: 1 } });

    await api().post(`/api/interests/${sent.body.id}/respond`).set(bride.auth).send({ action: 'accept' }).expect(200);
    s = await api().get('/api/notifications/summary').set(groom.auth).expect(200);
    expect(s.body.byType.interest_accepted).toBe(1);

    // unsaving before it is seen takes the notification back
    const other = await cm({ user: { gender: 'male' } });
    await api().put(`/api/shortlist/${bride.profileCode}`).set(other.auth).expect(200);
    await api().delete(`/api/shortlist/${bride.profileCode}`).set(other.auth).expect(200);
    s = await api().get('/api/notifications/summary').set(bride.auth).expect(200);
    expect(s.body.byType.shortlisted).toBe(0);
  });
});

describe('removing a connection and tab counts', () => {
  test('either member can remove a connection; numbers stop being shared; counts follow', async () => {
    const { createMember: cm } = require('./helpers');
    const bride = await cm({ user: { gender: 'female' } });
    const groom = await cm({ user: { gender: 'male' } });
    await api().put(`/api/shortlist/${bride.profileCode}`).set(groom.auth).expect(200);
    const sent = await api().post(`/api/interests/to/${bride.profileCode}`).set(groom.auth).send({}).expect(201);
    await api().post(`/api/interests/${sent.body.id}/respond`).set(bride.auth).send({ action: 'accept' }).expect(200);

    let s = await api().get('/api/notifications/summary').set(groom.auth).expect(200);
    expect(s.body.totals).toMatchObject({ saved: 1, savedMe: 0, connections: 1, sent: 0 });
    s = await api().get('/api/notifications/summary').set(bride.auth).expect(200);
    expect(s.body.totals).toMatchObject({ savedMe: 1, connections: 1 });

    await api().post(`/api/interests/${sent.body.id}/remove`).set(bride.auth).expect(200);
    const conns = await api().get('/api/interests?box=connections').set(groom.auth).expect(200);
    expect(conns.body.items).toHaveLength(0);
    const view = await api().get(`/api/profiles/${bride.profileCode}`).set(groom.auth).expect(200);
    expect(view.body.contact?.mobile).toBeUndefined();
    await api().post(`/api/contacts/${bride.profileCode}/call`).set(groom.auth).expect(403);
    await api().post(`/api/interests/${sent.body.id}/remove`).set(groom.auth).expect(404); // already removed

    // the groom can send a fresh interest later
    await api().post(`/api/interests/to/${bride.profileCode}`).set(groom.auth).send({}).expect(201);
  });
});

describe('real-time stream', () => {
  const http = require('http');
  const { app } = require('./helpers');
  test('a ticket opens the stream once, and a new interest is pushed live', async () => {
    const { createMember: cm } = require('./helpers');
    const bride = await cm({ user: { gender: 'female' } });
    const groom = await cm({ user: { gender: 'male' } });
    await api().get('/api/notifications/stream?ticket=nope').expect(401);
    const { body } = await api().post('/api/notifications/stream-ticket').set(bride.auth).expect(200);

    const server = http.createServer(app).listen(0);
    const port = server.address().port;
    const received = await new Promise((resolve, reject) => {
      let buf = '';
      const req = http.get(`http://127.0.0.1:${port}/api/notifications/stream?ticket=${body.ticket}`, (res) => {
        expect(res.headers['content-type']).toMatch(/text\/event-stream/);
        res.on('data', async (chunk) => {
          buf += chunk;
          if (buf.includes('event: ready') && !buf.includes('sent-once')) {
            buf += 'sent-once';
            await api().post(`/api/interests/to/${bride.profileCode}`).set(groom.auth).send({}).expect(201);
          }
          if (buf.includes('"kind":"interest_received"')) {
            req.destroy();
            resolve(buf);
          }
        });
      });
      req.on('error', (e) => (e.code === 'ECONNRESET' ? null : reject(e)));
      setTimeout(() => reject(new Error('no live event')), 8000);
    });
    server.close();
    expect(received).toContain(groom.profileCode);
    expect(received).not.toContain(groom.data.mobile);
    // tickets are single-use
    await api().get(`/api/notifications/stream?ticket=${body.ticket}`).expect(401);
  });
});

describe('mobile number visibility setting', () => {
  test('default: only after accepting; "members": anyone who can view the profile sees and can call', async () => {
    const { createMember: cm } = require('./helpers');
    const bride = await cm({ user: { gender: 'female' } });
    const groom = await cm({ user: { gender: 'male' } });
    let view = await api().get(`/api/profiles/${bride.profileCode}`).set(groom.auth).expect(200);
    expect(view.body.contact).toBeNull();
    expect(view.body.contactVisibility).toBe('connections');
    await api().post(`/api/contacts/${bride.profileCode}/call`).set(groom.auth).expect(403);

    await api().patch('/api/profile/me/visibility').set(bride.auth).send({ contactVisibility: 'everyone' }).expect(422);
    const r = await api().patch('/api/profile/me/visibility').set(bride.auth).send({ contactVisibility: 'members' }).expect(200);
    expect(r.body.contactVisibility).toBe('members');
    view = await api().get(`/api/profiles/${bride.profileCode}`).set(groom.auth).expect(200);
    expect(view.body.contact).toMatchObject({ sharedWithAll: true });
    expect(view.body.contact.mobile).toMatch(/^\+91/);
    await api().post(`/api/contacts/${bride.profileCode}/call`).set(groom.auth).expect(204);

    // never in lists / search cards
    const search = await api().get('/api/discovery/search').set(groom.auth).expect(200);
    expect(JSON.stringify(search.body)).not.toContain(view.body.contact.mobile);
  });
});
