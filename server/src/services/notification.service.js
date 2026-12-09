const { MatrimonialProfile, Notification } = require('../models');
const realtime = require('./realtime.service');
const alerts = require('./alert.service');
const push = require('./push.service');
const { background } = require('../utils/background');

/** Public bits of a member for a live pop-up (no contact details). */
async function memberSummary(userId) {
  const p = await MatrimonialProfile.findOne({ user: userId }).select('profileCode displayName gender').lean();
  return p ? { profileCode: p.profileCode, displayName: p.displayName, gender: p.gender } : null;
}

/** Records (or refreshes, as unread) a notification and pushes it live. Never breaks the action that triggered it. */
async function notify(user, actor, type) {
  try {
    await Notification.updateOne({ user, actor, type }, { $set: { createdAt: new Date(), readAt: null } }, { upsert: true });
    const member = await memberSummary(actor);
    if (member) realtime.push(user, { type: 'notification', kind: type, member, at: new Date() });
    if (type === 'interest_received' || type === 'interest_accepted') background(alerts.alert(user, type, member), 'alert'); // SMS/email, not awaited
    background(push.pushToUser(user, type, member), 'push'); // browser push to the member's devices, not awaited
  } catch (err) {
    console.warn(`[notify] ${type} failed: ${err.message}`);
  }
}

/** Takes back an unread notification when the action is undone (unsave, withdraw) before it was seen. */
async function retract(user, actor, type) {
  try {
    const r = await Notification.deleteOne({ user, actor, type, readAt: null });
    if (r.deletedCount) realtime.push(user, { type: 'counts' }); // badges refresh, no sound
  } catch (err) {
    console.warn(`[notify] retract ${type} failed: ${err.message}`);
  }
}

/** A profile just went live: tell online members of the opposite gender (live pop-up only, not stored). */
function announceNewProfile(profile) {
  if (!profile?.isPublished || !profile.accountActive || profile.hiddenFromDiscovery) return;
  const audience = profile.gender === 'male' ? 'female' : 'male';
  const member = { profileCode: profile.profileCode, displayName: profile.displayName, gender: profile.gender };
  realtime.pushToGender(audience, { type: 'notification', kind: 'new_profile', member, at: new Date() }, profile.user);
  background(alerts.alertNewProfile(profile, member), 'alert'); // opted-in members only, not awaited
  background(push.pushNewProfile(profile, member), 'push');
}

module.exports = { notify, retract, announceNewProfile };
