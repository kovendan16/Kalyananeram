const webpush = require('web-push');
const { api, setupDb, createMember } = require('./helpers');
const { PushSubscription } = require('../src/models');
const env = require('../src/config/env');

setupDb();

const sub = (n = 1) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/test-${n}`, keys: { p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', auth: 'tBHItJI5svbpez7KI4CCXg' } });

describe('browser push notifications', () => {
  beforeAll(() => {
    const k = webpush.generateVAPIDKeys();
    env.push.publicKey = k.publicKey;
    env.push.privateKey = k.privateKey;
  });
  afterAll(() => {
    env.push.publicKey = undefined;
    env.push.privateKey = undefined;
  });

  test('members subscribe a browser; a new interest is pushed without contact details; opt-out and expired subscriptions are respected', async () => {
    const spy = jest.spyOn(webpush, 'sendNotification').mockResolvedValue({ statusCode: 201 });
    const bride = await createMember({ user: { gender: 'female' } });
    const groom = await createMember({ user: { gender: 'male' } });

    const key = await api().get('/api/notifications/push/key').set(bride.auth).expect(200);
    expect(key.body.publicKey).toBe(env.push.publicKey);
    await api().post('/api/notifications/push/subscribe').set(bride.auth).send({ endpoint: 'http://insecure.example/x', keys: sub().keys }).expect(422);
    await api().post('/api/notifications/push/subscribe').set(bride.auth).send(sub(1)).expect(201);
    await api().post('/api/notifications/push/subscribe').set(bride.auth).send(sub(1)).expect(201); // idempotent
    expect(await PushSubscription.countDocuments()).toBe(1);

    await api().post(`/api/interests/to/${bride.profileCode}`).set(groom.auth).send({}).expect(201);
    await new Promise((r) => setTimeout(r, 100));
    expect(spy).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(spy.mock.calls[0][1]);
    expect(payload).toMatchObject({ kind: 'interest_received', url: `/profiles/${groom.profileCode}` });
    expect(payload.body).toContain(groom.profileCode);
    expect(JSON.stringify(payload)).not.toMatch(/\+91|@/);

    // opt-out
    await api().patch('/api/account/alerts').set(bride.auth).send({ push: false }).expect(200);
    spy.mockClear();
    await api().put(`/api/shortlist/${bride.profileCode}`).set(groom.auth).expect(200);
    await new Promise((r) => setTimeout(r, 100));
    expect(spy).not.toHaveBeenCalled();

    // expired subscription is removed
    await api().patch('/api/account/alerts').set(bride.auth).send({ push: true }).expect(200);
    spy.mockRejectedValue(Object.assign(new Error('gone'), { statusCode: 410 }));
    await require('../src/services/push.service').pushToUser((await PushSubscription.findOne()).user, 'interest_accepted', { displayName: 'X', profileCode: 'KN999' });
    expect(await PushSubscription.countDocuments()).toBe(0);

    await api().post('/api/notifications/push/unsubscribe').set(bride.auth).send({ endpoint: sub(1).endpoint }).expect(200);
    spy.mockRestore();
  });
});
