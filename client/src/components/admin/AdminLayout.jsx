import { useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAdmin } from '../../context/AdminAuthContext';
import { LogoMark } from '../Logo';
import { PageLoader, cx } from '../ui';

const NAV = [
  { to: '/admin', label: 'Dashboard', perm: 'dashboard:view', end: true, icon: 'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z' },
  { to: '/admin/users', label: 'Members', perm: 'users:view', icon: 'M16 11a4 4 0 10-4-4 4 4 0 004 4zm-8 0a3 3 0 10-3-3 3 3 0 003 3zm0 2c-2.7 0-8 1.3-8 4v3h8v-3c0-1.1.4-2.1 1.2-3A11 11 0 008 13zm8 0c-2.7 0-8 1.3-8 4v3h16v-3c0-2.7-5.3-4-8-4z' },
  { label: 'Verifications', perm: 'verifications:review', soon: 'Phase 2', icon: 'M12 2l7 3v6c0 4.4-3 8.4-7 9.9C8 19.4 5 15.4 5 11V5l7-3z' },
  { to: '/admin/reports', label: 'Reports', perm: 'reports:manage', icon: 'M5 3v18h2v-7h5l1 2h6V5h-6l-1-2H5z' },
  { to: '/admin/banned', label: 'Banned accounts', perm: 'users:view', icon: 'M12 2a10 10 0 100 20 10 10 0 000-20zM4 12a8 8 0 0112.9-6.3L5.7 16.9A7.9 7.9 0 014 12zm8 8a7.9 7.9 0 01-4.9-1.7L18.3 7.1A8 8 0 0112 20z' },
  { to: '/admin/team', label: 'Admin team', perm: 'admins:manage', icon: 'M12 1l9 4v6c0 5.5-3.8 10.7-9 12-5.2-1.3-9-6.5-9-12V5l9-4zm0 6a3 3 0 100 6 3 3 0 000-6zm0 8c-2 0-6 1-6 3v.5c1.6 1.6 3.7 2.6 6 2.9 2.3-.3 4.4-1.3 6-2.9V18c0-2-4-3-6-3z' },
  { to: '/admin/audit', label: 'Audit log', perm: 'audit:view', icon: 'M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z' },
];

function NavItems({ onNavigate }) {
  const { can } = useAdmin();
  return (
    <ul className="space-y-1">
      {NAV.filter((n) => can(n.perm)).map((n) => (
        <li key={n.label}>
          {n.soon ? (
            <span className="flex cursor-not-allowed items-center gap-3 rounded-lg px-3 py-2 text-sm text-cream/40" title={`Arrives in ${n.soon}`}>
              <svg viewBox="0 0 24 24" className="size-[18px] fill-current" aria-hidden="true">
                <path d={n.icon} />
              </svg>
              {n.label}
              <span className="ml-auto rounded bg-white/10 px-1.5 py-0.5 text-[10px] tracking-wide uppercase">{n.soon}</span>
            </span>
          ) : (
            <NavLink
              to={n.to}
              end={n.end}
              onClick={onNavigate}
              className={({ isActive }) =>
                cx('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition', isActive ? 'bg-gold-400 text-maroon-900' : 'text-cream/80 hover:bg-white/10 hover:text-cream')
              }
            >
              <svg viewBox="0 0 24 24" className="size-[18px] fill-current" aria-hidden="true">
                <path d={n.icon} />
              </svg>
              {n.label}
            </NavLink>
          )}
        </li>
      ))}
    </ul>
  );
}

export function AdminLayout() {
  const { status, admin, logout } = useAdmin();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  if (status === 'loading') return <PageLoader label="Loading admin console…" />;
  if (status !== 'authenticated') return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;

  const sidebar = (
    <div className="flex h-full flex-col">
      <Link to="/admin" className="mb-8 flex items-center gap-2.5 px-2">
        <LogoMark className="size-11" light />
        <span className="leading-tight">
          <span className="block font-serif text-xl font-semibold text-cream">Kalyana Neram</span>
          <span className="block text-[11px] tracking-[.2em] text-gold-300 uppercase">Admin console</span>
        </span>
      </Link>
      <nav aria-label="Admin">
        <NavItems onNavigate={() => setOpen(false)} />
      </nav>
      <div className="mt-auto rounded-xl bg-white/5 p-3 text-sm">
        <p className="font-medium text-cream">{admin.name}</p>
        <p className="text-xs text-gold-300">{admin.roleLabel}</p>
        <p className="truncate text-xs text-cream/50">{admin.email}</p>
        <button
          onClick={async () => {
            await logout();
            navigate('/admin/login');
          }}
          className="mt-3 w-full rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-cream hover:bg-white/10"
        >
          Log out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-[#f7f3ee] lg:grid lg:grid-cols-[256px_1fr]">
      <aside className="hidden bg-maroon-900 p-4 lg:sticky lg:top-0 lg:block lg:h-dvh">{sidebar}</aside>
      <header className="flex items-center justify-between bg-maroon-900 px-4 py-3 lg:hidden">
        <span className="flex items-center gap-2 font-serif text-lg text-cream">
          <LogoMark className="size-7" light /> Admin
        </span>
        <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-cream" aria-label="Open menu">
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
          </svg>
        </button>
      </header>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-maroon-900 p-4">{sidebar}</aside>
        </div>
      )}
      <main className="min-w-0 p-4 sm:p-6 lg:p-8" key={location.pathname}>
        <div className="animate-fade-up">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

/** Wraps a page that needs a permission the current admin might lack. */
export function RequirePermission({ perm, children }) {
  const { can } = useAdmin();
  if (!can(perm)) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <h1 className="text-3xl font-semibold text-maroon-800">Not available for your role</h1>
        <p className="mt-2 text-sm text-maroon-900/60">Ask a Super Admin if you need access.</p>
      </div>
    );
  }
  return children;
}

const STATUS_STYLE = {
  active: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  pending_verification: 'bg-slate-100 text-slate-700 ring-slate-200',
  deactivated: 'bg-slate-100 text-slate-600 ring-slate-200',
  restricted: 'bg-amber-50 text-amber-800 ring-amber-200',
  suspended: 'bg-orange-50 text-orange-800 ring-orange-200',
  banned: 'bg-red-50 text-red-800 ring-red-200',
  deleted: 'bg-slate-100 text-slate-500 ring-slate-200 line-through',
  disabled: 'bg-slate-100 text-slate-600 ring-slate-200',
};
const STATUS_LABEL = { pending_verification: 'Pending OTP' };

/** Status always shows a text label; colour is a secondary cue. */
export function StatusBadge({ status }) {
  return (
    <span className={cx('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1', STATUS_STYLE[status] || STATUS_STYLE.deactivated)}>
      {STATUS_LABEL[status] || status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-4xl font-semibold text-maroon-800">{title}</h1>
        {subtitle && <p className="text-sm text-maroon-900/55">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}

export const fmtDate = (d, withTime = false) =>
  d ? new Date(d).toLocaleString('en-IN', withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }) : '—';
