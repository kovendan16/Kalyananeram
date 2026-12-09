/**
 * Browser push notifications: system pop-ups even when the site is closed.
 * State: 'unsupported' | 'denied' | 'off' | 'on'
 */
import api from './api';

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function keyToBytes(base64) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  return navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready);
}

export async function pushState() {
  if (!supported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

/** Asks permission (must be called from a click) and registers this browser with the server. */
export async function enablePush() {
  if (!supported()) throw new Error('This browser does not support notifications.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error(permission === 'denied' ? 'Notifications are blocked. Allow them in your browser’s site settings (🔒 in the address bar).' : 'Notifications were not allowed.');
  const { data } = await api.get('/notifications/push/key');
  if (!data.publicKey) throw new Error('Push notifications are not configured on the server yet.');
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(data.publicKey) });
  await api.post('/notifications/push/subscribe', sub.toJSON());
  return 'on';
}

/** Stops pushes to this browser (also used on logout, so a shared device stops getting them). */
export async function disablePush() {
  if (!supported()) return 'unsupported';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await api.post('/notifications/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  return 'off';
}

/** After login: if this browser is already subscribed, link it to the member now signed in. */
export async function syncPush() {
  if (!supported() || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) await api.post('/notifications/push/subscribe', sub.toJSON()).catch(() => {});
}
