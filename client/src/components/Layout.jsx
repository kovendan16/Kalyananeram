import { useEffect, useState } from 'react';
import api from '../lib/api';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Logo, LogoMark } from './Logo';
import { initials } from '../lib/format';
import { cx } from './ui';
import { NotificationBell } from './NotificationBell';
import { LiveNotifications } from './LiveNotifications';
import { NOTIFICATIONS_CHANGED } from '../lib/notifications';
import { InstallAppButton, InstallBanner } from './InstallApp';
import { syncPush } from '../lib/push';

const NAV = [
  { to: '/dashboard', label: 'Home' },
  { to: '/discover', label: 'Discover' },
  { to: '/search', label: 'Advanced Search' },
  { to: '/interests', label: 'Interests', badge: 'interests' },
  { to: '/saved', label: 'Saved', badge: 'saved' },
  { to: '/profile/setup', label: 'My Profile' },
  { to: '/settings', label: 'Settings' },
];

function UserMenu({ unread = 0, showBell = false }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="flex shrink-0 items-center gap-3">
      <InstallAppButton className="hidden min-[1700px]:inline-flex" />
      {showBell && <NotificationBell unread={unread} />}
      <span className="hidden items-center gap-2.5 min-[1700px]:flex">
        <span className="grid size-10 place-items-center rounded-full bg-gradient-to-br from-maroon-500 to-maroon-700 font-display text-sm font-bold text-gold-200 ring-2 ring-gold-200">
          {initials(user?.fullName || '')}
        </span>
        <span className="text-[15px] font-medium text-ink">{user?.fullName?.split(' ')[0]}</span>
      </span>
      <button
        onClick={async () => {
          await logout();
          navigate('/login');
        }}
        className="shrink-0 rounded-xl border border-maroon-600/50 px-4 py-2 text-[15px] font-medium whitespace-nowrap text-maroon-700 transition hover:bg-maroon-50"
      >
        Log out
      </button>
    </div>
  );
}

export function AppLayout() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { profile } = useAuth();
  const [counts, setCounts] = useState({ unread: 0, byType: {}, interestsPending: 0 });
  useEffect(() => {
    if (profile?.isPublished) syncPush(); // link this browser's pop-ups to the member signed in
  }, [profile?.isPublished]);
  useEffect(() => {
    if (!profile?.isPublished) return undefined;
    const refresh = () => api.get('/notifications/summary', { silent: true }).then((r) => setCounts(r.data)).catch(() => {});
    refresh();
    const timer = setInterval(refresh, 60000); // new shortlists / interests show up within a minute
    window.addEventListener(NOTIFICATIONS_CHANGED, refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener(NOTIFICATIONS_CHANGED, refresh);
    };
  }, [pathname, profile?.isPublished]);
  const badge = (kind) => {
    const n = kind === 'interests' ? counts.interestsPending : kind === 'saved' ? counts.byType?.shortlisted || 0 : 0;
    // Saved: no new shortlists -> show how many profiles the member has saved (neutral badge).
    const total = kind === 'saved' ? counts.totals?.saved || 0 : 0;
    if (!n && total) {
      return (
        <span className="ml-1.5 inline-grid h-5 min-w-5 place-items-center rounded-full bg-gold-100 px-1 align-middle text-[11px] font-bold text-maroon-700 ring-1 ring-gold-300" aria-label={`${total} saved`}>
          {total > 99 ? '99+' : total}
        </span>
      );
    }
    return n > 0 ? (
      <span className="ml-1.5 inline-grid h-5 min-w-5 place-items-center rounded-full bg-gold-400 px-1 align-middle text-[11px] font-bold text-maroon-900 shadow-sm" aria-label={`${n} new`}>
        {n > 99 ? '99+' : n}
      </span>
    ) : null;
  };
  return (
    <div className="flex min-h-dvh flex-col bg-[#fdf8f0]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded focus:bg-white focus:p-2">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-gold-200/70 bg-[#fdf8f0]/95 backdrop-blur">
        <div className="flex h-[78px] w-full items-center justify-between gap-4 px-4 sm:px-6 xl:gap-6 xl:px-8 2xl:gap-10 2xl:px-10">
          <Link to="/dashboard" aria-label="Kalyana Neram home" className="flex shrink-0 items-center gap-3">
            <LogoMark className="size-12 sm:size-14" />
            <span className="leading-none">
              <span className="block font-display text-[1.6rem] font-bold text-maroon-600 sm:text-[1.85rem]">KalyanaNeram</span>
              <span className="mt-0.5 hidden font-serif text-[13px] font-semibold whitespace-nowrap text-maroon-900/75 italic sm:block">Where Families Meet, Relationships Begin</span>
            </span>
          </Link>
          <nav className="hidden min-w-0 flex-1 items-center justify-center gap-0.5 xl:flex" aria-label="Main">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  cx('rounded-xl px-2.5 py-2.5 text-[15px] font-medium whitespace-nowrap transition 2xl:px-3.5', isActive ? 'bg-maroon-600 text-white shadow-sm' : 'text-ink hover:text-maroon-600')
                }
              >
                {n.label}
                {n.badge && badge(n.badge)}
              </NavLink>
            ))}
          </nav>
          <div className="hidden xl:block">
            <UserMenu unread={counts.unread} showBell={Boolean(profile?.isPublished)} />
          </div>
          <div className="flex items-center gap-2 xl:hidden">
          {profile?.isPublished && <NotificationBell unread={counts.unread} />}
          <button className="rounded-lg p-2 text-maroon-700" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Menu">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2">
              <path d={open ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} strokeLinecap="round" />
            </svg>
          </button>
          </div>
        </div>
        {open && (
          <nav className="border-t border-maroon-900/8 px-4 py-3 xl:hidden" aria-label="Main mobile">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                onClick={() => setOpen(false)}
                className={({ isActive }) => cx('block rounded-lg px-3 py-2.5 font-medium', isActive ? 'bg-maroon-600 text-white' : 'text-maroon-900/80')}
              >
                {n.label}
                {n.badge && badge(n.badge)}
              </NavLink>
            ))}
            <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-maroon-900/8 pt-2">
              <InstallAppButton />
              <UserMenu unread={counts.unread} />
            </div>
          </nav>
        )}
      </header>
      <InstallBanner />
      {profile?.isPublished && <LiveNotifications />}
      <PasswordResetBanner />
      <main id="main" key={pathname} className="mx-auto w-full max-w-7xl flex-1 animate-fade-up bg-transparent px-4 py-8 sm:px-6">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}

/** Shown after an admin issued a temporary password, until the member chooses their own. */
function PasswordResetBanner() {
  const { user } = useAuth();
  if (!user?.mustChangePassword) return null;
  return (
    <div className="bg-gold-100 px-4 py-2.5 text-center text-sm text-maroon-900" role="status">
      You're using a temporary password set by our support team.{' '}
      <Link to="/settings" className="font-semibold text-maroon-700 underline">
        Choose your own password now
      </Link>
    </div>
  );
}

export function Footer() {
  return (
    <footer className="bg-maroon-600 text-cream">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-6 py-6 text-sm text-cream/80 sm:flex-row">
        <span className="flex items-center gap-3">
          <LogoMark className="size-9" light />
          © {new Date().getFullYear()} Kalyana Neram · <span className="font-tamil">கல்யாண நேரம்</span>
        </span>
        <span className="flex flex-wrap items-center justify-center gap-3">
          <nav className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-cream/90" aria-label="Legal">
            <Link to="/terms" className="hover:underline">Terms of Use</Link>
            <Link to="/privacy" className="hover:underline">Privacy Policy</Link>
            <Link to="/disclaimer" className="hover:underline">Disclaimer</Link>
          </nav>
          <InstallAppButton className="border-gold-300 text-gold-200 hover:bg-white/10" />
        </span>
      </div>
    </footer>
  );
}

/** Centered card layout for auth screens. */
export function AuthLayout({ title, subtitle, children, wide = false }) {
  return (
    <div className="kolam-bg flex min-h-dvh flex-col">
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10">
        <Link to="/" className="mb-8" aria-label="Kalyana Neram home">
          <Logo size="lg" />
        </Link>
        <div className={cx('card w-full animate-fade-up p-6 sm:p-8', wide ? 'max-w-2xl' : 'max-w-md')}>
          <h1 className="text-3xl font-semibold text-maroon-800">{title}</h1>
          {subtitle && <p className="mt-1 mb-6 text-sm text-maroon-900/60">{subtitle}</p>}
          {children}
        </div>
      </div>
    </div>
  );
}
