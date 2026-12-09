import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import { NOTIFICATIONS_CHANGED } from '../lib/notifications';
import { playChime } from '../lib/sound';

const COPY = {
  interest_received: { icon: '💌', text: (n) => `${n} sent you an interest`, to: () => '/interests?box=received' },
  interest_accepted: { icon: '🤝', text: (n) => `${n} accepted your interest — you can call now`, to: (m) => `/profiles/${m.profileCode}` },
  shortlisted: { icon: '♥', text: (n) => `${n} shortlisted your profile`, to: () => '/saved?tab=me' },
  new_profile: { icon: '✨', text: (n) => `New profile: ${n} just joined`, to: (m) => `/profiles/${m.profileCode}` },
};

/** Keeps a live connection to the server; on each event: chime, pop-up, and badge refresh. */
export function LiveNotifications() {
  const [toasts, setToasts] = useState([]);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    let es;
    let retry;
    const connect = async () => {
      try {
        const { data } = await api.post('/notifications/stream-ticket');
        if (!alive.current) return;
        es = new EventSource(`/api/notifications/stream?ticket=${encodeURIComponent(data.ticket)}`);
        es.addEventListener('notification', (e) => {
          const ev = JSON.parse(e.data);
          const c = COPY[ev.kind];
          if (!c || !ev.member) return;
          playChime();
          const id = `${Date.now()}-${Math.random()}`;
          setToasts((t) => [...t.slice(-2), { id, icon: c.icon, text: c.text(ev.member.displayName), to: c.to(ev.member) }]);
          setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 7000);
          window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
        });
        es.addEventListener('counts', () => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED)));
        es.onerror = () => {
          // tickets are single-use, so reconnect with a fresh one
          es.close();
          if (alive.current) retry = setTimeout(connect, 5000);
        };
      } catch {
        if (alive.current) retry = setTimeout(connect, 15000);
      }
    };
    connect();
    return () => {
      alive.current = false;
      clearTimeout(retry);
      es?.close();
    };
  }, []);

  if (!toasts.length) return null;
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-[min(92vw,360px)] flex-col gap-2" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto flex animate-fade-up items-center gap-3 rounded-2xl bg-white p-3.5 shadow-[0_18px_40px_-16px_rgba(43,18,22,.5)] ring-1 ring-gold-300">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gold-100 text-lg" aria-hidden="true">
            {t.icon}
          </span>
          <Link to={t.to} onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} className="min-w-0 flex-1 text-sm font-medium text-ink hover:text-maroon-700">
            {t.text}
            <span className="block text-xs font-semibold text-gold-600">View →</span>
          </Link>
          <button type="button" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} className="rounded-full p-1 text-maroon-900/40 hover:text-maroon-700" aria-label="Dismiss">
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
