/**
 * Browser push notifications (Web Push + VAPID): system pop-ups even when the site is closed.
 * Payloads carry only a first name + Profile ID and a link - never contact details or photos.
 * Never breaks the action that triggered it.
 */
const webpush = require('web-push');
const env = require('../config/env');
const { PushSubscription, User } = require('../models');

let configured = '';
/** Push works once VAPID keys are set; configured lazily so a key change is picked up. */
function isEnabled() {
  const { publicKey, privateKey, subject } = env.push;
  if (!publicKey || !privateKey) return false;
  if (configured !== publicKey) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    configured = publicKey;
  }
  return true;
}

const TEXT = {
  interest_received: (m) => ({ title: '💌 New interest', body: `${m.displayName} (${m.profileCode}) sent you an interest. Tap to respond.` }),
  interest_accepted: (m) => ({ title: '🎉 Interest accepted', body: `${m.displayName} accepted your interest — you're connected now.` }),
  shortlisted: (m) => ({ title: '♡ Someone shortlisted you', body: `${m.displayName} (${m.profileCode}) added you to their shortlist.` }),
  new_profile: (m) => ({ title: '✨ New profile', body: `${m.displayName} (${m.profileCode}) just joined Kalyana Neram.` }),
};

function payloadFor(kind, member) {
  const t = TEXT[kind]?.(member);
  if (!t) return null;
  const url = kind === 'interest_received' || kind === 'interest_accepted' ? `/profiles/${member.profileCode}` : kind === 'shortlisted' ? '/saved?tab=me' : `/profiles/${member.profileCode}`;
  return { ...t, url, tag: `${kind}-${member.profileCode}`, kind, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png' };
}

async function sendToSubscriptions(subs, payload) {
  const body = JSON.stringify(payload);
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, body, { TTL: 6 * 3600, urgency: 'high' });
        await PushSubscription.updateOne({ _id: s._id }, { $set: { lastSentAt: new Date() } });
      } catch (err) {
        // 404/410: the browser unsubscribed or the subscription expired - forget it.
        if (err.statusCode === 404 || err.statusCode === 410) await PushSubscription.deleteOne({ _id: s._id });
        else if (!env.isTest) console.warn(`[push] send failed (${err.statusCode || err.message})`);
      }
    })
  );
}

/** Push one event to every device of one member (if they haven't switched push off). */
async function pushToUser(userId, kind, member) {
  if (!isEnabled() || !member) return;
  try {
    const payload = payloadFor(kind, member);
    if (!payload) return;
    const user = await User.findById(userId).select('status alerts').lean();
    if (!user || user.status !== 'active' || user.alerts?.push === false) return;
    if (kind === 'new_profile' && !user.alerts?.pushNewProfiles) return;
    const subs = await PushSubscription.find({ user: userId }).lean();
    if (subs.length) await sendToSubscriptions(subs, payload);
  } catch (err) {
    console.warn(`[push] ${kind} failed: ${err.message}`);
  }
}

/** New profile: only members of the opposite gender who opted in to new-profile pushes. */
async function pushNewProfile(profile, member) {
  if (!isEnabled()) return;
  try {
    const audience = profile.gender === 'male' ? 'female' : 'male';
    const users = await User.find({ gender: audience, status: 'active', 'alerts.pushNewProfiles': true, 'alerts.push': { $ne: false } }).select('_id').limit(1000).lean();
    const subs = await PushSubscription.find({ user: { $in: users.map((u) => u._id) } }).lean();
    if (subs.length) await sendToSubscriptions(subs, payloadFor('new_profile', member));
  } catch (err) {
    console.warn(`[push] new_profile failed: ${err.message}`);
  }
}

module.exports = { isEnabled, pushToUser, pushNewProfile, payloadFor };
