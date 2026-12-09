/**
 * Off-app alerts (SMS + email) for important events. Never breaks the action that triggered it.
 * SMS costs money per message: members choose what they get, and each member has a daily cap.
 */
const env = require('../config/env');
const { User } = require('../models');
const notifications = require('./notifications');

const BRAND = 'Kalyana Neram';
const SMS_PREF = { interest_received: 'smsInterests', interest_accepted: 'smsInterests', new_profile: 'smsNewProfiles' };

function message(kind, member) {
  const who = member ? `${member.displayName} (${member.profileCode})` : 'A member';
  if (kind === 'interest_received') return `${BRAND}: ${who} sent you an interest. Open the app to accept or decline.`;
  if (kind === 'interest_accepted') return `${BRAND}: ${who} accepted your interest. You can now view their contact details in the app.`;
  if (kind === 'new_profile') return `${BRAND}: New profile - ${who} just joined. Open the app to view.`;
  return null;
}

const today = () => new Date().toISOString().slice(0, 10);

/** Reserves one SMS from today's allowance atomically; false when the cap is reached. */
async function reserveSms(userId) {
  const day = today();
  const fresh = await User.updateOne({ _id: userId, smsDay: { $ne: day } }, { $set: { smsDay: day, smsCount: 1 } });
  if (fresh.modifiedCount) return true;
  const more = await User.updateOne({ _id: userId, smsDay: day, smsCount: { $lt: env.sms.dailyCap } }, { $inc: { smsCount: 1 } });
  return more.modifiedCount === 1;
}

async function alert(userId, kind, member) {
  const text = message(kind, member);
  if (!text) return;
  try {
    const user = await User.findById(userId).select('status mobile mobileVerifiedAt email emailVerifiedAt alerts');
    if (!user || user.status !== 'active') return;
    const pref = SMS_PREF[kind];
    const wantsSms = pref === 'smsNewProfiles' ? Boolean(user.alerts?.smsNewProfiles) : user.alerts?.[pref] !== false;
    const jobs = [];
    if (env.sms.alerts && wantsSms && user.mobileVerifiedAt && (await reserveSms(user._id))) {
      jobs.push(notifications.sms.send({ to: user.mobile, text }));
    }
    // Email is free: interests only (not every new profile), and only to a verified address.
    if (kind !== 'new_profile' && user.email && user.emailVerifiedAt && user.alerts?.email !== false) {
      jobs.push(notifications.email.send({ to: user.email, subject: text.replace(`${BRAND}: `, ''), text: `${text}\n\nManage alerts in Settings.` }));
    }
    await Promise.all(jobs);
  } catch (err) {
    console.warn(`[alert] ${kind} failed: ${err.message}`);
  }
}

/** New profile: SMS only members of the opposite gender who opted in (capped per day). */
async function alertNewProfile(profile, member) {
  if (!env.sms.alerts) return;
  try {
    const audience = profile.gender === 'male' ? 'female' : 'male';
    const users = await User.find({ gender: audience, status: 'active', mobileVerifiedAt: { $ne: null }, 'alerts.smsNewProfiles': true }).select('_id').limit(500).lean();
    for (const u of users) await alert(u._id, 'new_profile', member);
  } catch (err) {
    console.warn(`[alert] new_profile failed: ${err.message}`);
  }
}

module.exports = { alert, alertNewProfile, message };
