import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import { markNotificationsRead, timeAgo } from '../lib/notifications';
import { playChime, setSoundEnabled, soundEnabled } from '../lib/sound';
import { PhotoFrame } from './ProfileCard';
import { PushPrompt } from './PushToggle';
import { cx } from './ui';

const TEXT = {
  shortlisted: { verb: 'shortlisted your profile', icon: '♥', link: () => '/saved?tab=me' },
  interest_received: { verb: 'sent you an interest', icon: '💌', link: () => '/interests?box=received' },
  interest_accepted: { verb: 'accepted your interest — you can call now', icon: '🤝', link: (n) => `/profiles/${n.member.profileCode}` },
};

export function NotificationBell({ unread = 0 }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(null);
  const [sound, setSound] = useState(soundEnabled());
  const toggleSound = () => {
    setSoundEnabled(!sound);
    setSound(!sound);
    if (!sound) setTimeout(playChime, 50); // preview
  };
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    api
      .get('/notifications')
      .then((r) => {
        if (!alive) return;
        setItems(r.data.items);
        if (r.data.unread) markNotificationsRead(); // opening the list counts as seeing them
      })
      .catch(() => alive && setItems([]));
    const onDoc = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      alive = false;
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'}
        className="relative grid size-11 place-items-center rounded-full text-maroon-700 ring-1 ring-maroon-900/10 transition hover:bg-maroon-50"
      >
        <svg viewBox="0 0 24 24" className="size-[22px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8a6 6 0 10-12 0c0 7-3 8.5-3 8.5h18S18 15 18 8z" />
          <path d="M13.7 20a2 2 0 01-3.4 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-gold-400 px-1 text-[11px] font-bold text-maroon-900 shadow-sm ring-2 ring-[#fdf8f0]">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-2xl bg-white shadow-[0_24px_48px_-18px_rgba(43,18,22,.45)] ring-1 ring-maroon-900/10">
          <div className="flex items-center justify-between border-b border-gold-200/70 px-4 py-3">
            <p className="font-display text-lg font-semibold text-maroon-700">Notifications</p>
            <span className="flex items-center gap-2">
              {unread > 0 && <span className="rounded-full bg-gold-100 px-2 py-0.5 text-xs font-semibold text-maroon-700">{unread} new</span>}
              <button type="button" onClick={toggleSound} aria-pressed={sound} title={sound ? 'Sound on — click to mute' : 'Sound off — click to turn on'} className="rounded-full px-2 py-1 text-sm ring-1 ring-maroon-900/10 hover:bg-gold-50">
                {sound ? '🔔 Sound on' : '🔕 Muted'}
              </button>
            </span>
          </div>
          <PushPrompt />
          <div className="max-h-[420px] overflow-y-auto">
            {!items ? (
              <p className="px-4 py-6 text-center text-sm text-maroon-900/50">Loading…</p>
            ) : !items.length ? (
              <div className="px-4 py-8 text-center">
                <p className="text-2xl" aria-hidden="true">🔔</p>
                <p className="mt-1 text-sm text-maroon-900/60">No notifications yet. You'll see who shortlists you or sends an interest here.</p>
              </div>
            ) : (
              <ul>
                {items.map((n) => {
                  const t = TEXT[n.type];
                  return (
                    <li key={n.id}>
                      <Link
                        to={t.link(n)}
                        onClick={() => setOpen(false)}
                        className={cx('flex items-center gap-3 border-b border-maroon-900/5 px-4 py-3 transition hover:bg-gold-50', !n.read && 'bg-maroon-50/50')}
                      >
                        <span className="relative size-11 shrink-0">
                          <span className="block size-11 overflow-hidden rounded-full ring-1 ring-gold-200">
                            <PhotoFrame photo={n.member.photo} name={n.member.displayName} gender={n.member.gender} compact />
                          </span>
                          <span className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full bg-white text-[11px] text-maroon-600 shadow" aria-hidden="true">
                            {t.icon}
                          </span>
                        </span>
                        <span className="min-w-0 flex-1 text-sm">
                          <span className="text-ink">
                            <strong className="font-semibold">{n.member.displayName}</strong> {t.verb}
                          </span>
                          <span className="mt-0.5 block text-xs text-maroon-900/50">
                            {n.member.profileCode} · {timeAgo(n.at)}
                          </span>
                        </span>
                        {!n.read && <span className="size-2.5 shrink-0 rounded-full bg-maroon-600" aria-label="new" />}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
