import { useEffect, useState } from 'react';
import api from './api';

/** Pages fire this after marking notifications read so the header badges refresh right away. */
export const NOTIFICATIONS_CHANGED = 'kn:notifications-changed';

export async function markNotificationsRead(body = {}) {
  try {
    const { data } = await api.post('/notifications/read', body);
    if (data.updated) window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
  } catch {
    /* badges are best-effort */
  }
}

export function timeAgo(date) {
  const s = Math.max(0, (Date.now() - new Date(date).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
  return new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** Badge numbers for tabs (Saved / Interests). Refreshes whenever notifications or lists change. */
export function useCounts() {
  const [counts, setCounts] = useState(null);
  useEffect(() => {
    const refresh = () =>
      api
        .get('/notifications/summary')
        .then((r) => setCounts(r.data))
        .catch(() => {});
    refresh();
    window.addEventListener(NOTIFICATIONS_CHANGED, refresh);
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED, refresh);
  }, []);
  return counts;
}

/** Call after something that changes the counts (remove a saved profile, end a connection…). */
export const countsChanged = () => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
