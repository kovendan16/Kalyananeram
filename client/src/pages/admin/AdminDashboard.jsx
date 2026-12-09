import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import adminApi from '../../lib/adminApi';
import { errorMessage } from '../../lib/api';
import { useAdmin } from '../../context/AdminAuthContext';
import { PageHeader, RequirePermission } from '../../components/admin/AdminLayout';
import { ErrorState, PageLoader, cx } from '../../components/ui';

const nf = new Intl.NumberFormat('en-IN');

function Tile({ label, value, sub, to, pending }) {
  const body = (
    <>
      <p className="text-sm text-maroon-900/60">{label}</p>
      {pending ? (
        <>
          <p className="mt-1 font-serif text-4xl font-semibold text-maroon-900/25">—</p>
          <p className="mt-1 text-xs text-maroon-900/45">Arrives in {pending}</p>
        </>
      ) : (
        <>
          <p className="mt-1 font-serif text-4xl leading-none font-semibold text-maroon-800 tabular-nums">{nf.format(value)}</p>
          {sub && <p className="mt-2 text-xs text-maroon-900/50">{sub}</p>}
        </>
      )}
    </>
  );
  return to ? (
    <Link to={to} className="card block p-5 transition hover:ring-gold-300">
      {body}
    </Link>
  ) : (
    <div className="card p-5">{body}</div>
  );
}

/** Single-series column chart: thin rounded columns, recessive grid, per-column hover tooltip, table fallback. */
function RegistrationsChart({ data }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(4, ...data.map((d) => d.count));
  // Round the axis up to a "nice" number (1, 2, 2.5, 5 × 10^n) so the midline is a round value too.
  const mag = 10 ** Math.floor(Math.log10(max));
  const niceMax = [1, 2, 2.5, 5, 10].map((s) => s * mag).find((v) => v >= max);
  const ticks = [0, niceMax / 2, niceMax];
  const short = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const total = data.reduce((s, d) => s + d.count, 0);
  const last = data.at(-1);

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="reg-title">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id="reg-title" className="text-2xl font-semibold text-maroon-800">
            New registrations
          </h2>
          <p className="text-sm text-maroon-900/55">Last 14 days · {nf.format(total)} total</p>
        </div>
      </div>

      <div className="relative flex gap-3">
        {/* y axis */}
        <div className="relative h-48 w-6 shrink-0 text-right text-[11px] text-maroon-900/45 tabular-nums" aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ bottom: `calc(${(t / niceMax) * 100}% - 0px)`, transform: 'translateY(50%)' }}>
              {t}
            </span>
          ))}
        </div>
        <div className="relative h-48 flex-1">
          {ticks.map((t) => (
            <div key={t} className={cx('absolute inset-x-0 border-t', t === 0 ? 'border-maroon-900/25' : 'border-dashed border-maroon-900/10')} style={{ bottom: `${(t / niceMax) * 100}%` }} aria-hidden="true" />
          ))}
          <div className="absolute inset-0 flex items-end gap-[2px]" role="img" aria-label={`Daily registrations for the last 14 days; ${last.count} today.`}>
            {data.map((d, i) => {
              const h = (d.count / niceMax) * 100;
              return (
                <div
                  key={d.date}
                  className="group relative flex h-full flex-1 cursor-default items-end justify-center"
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  tabIndex={0}
                  aria-label={`${short(d.date)}: ${d.count} registrations`}
                >
                  <div className={cx('w-full max-w-7 rounded-t-[4px] transition-colors', hover === i ? 'bg-maroon-700' : 'bg-maroon-500')} style={{ height: `${Math.max(h, d.count ? 2 : 0)}%` }} />
                  {i === data.length - 1 && d.count > 0 && hover === null && (
                    <span className="absolute text-xs font-semibold text-maroon-800 tabular-nums" style={{ bottom: `calc(${h}% + 4px)` }}>
                      {d.count}
                    </span>
                  )}
                  {hover === i && (
                    <div className="pointer-events-none absolute z-10 -translate-y-2 rounded-lg bg-ink px-2.5 py-1.5 text-xs whitespace-nowrap text-white shadow-lg" style={{ bottom: `${h}%` }}>
                      <span className="block text-white/70">{short(d.date)}</span>
                      <span className="font-semibold tabular-nums">{d.count}</span> registrations
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="mt-2 ml-9 flex gap-[2px] text-[11px] text-maroon-900/45" aria-hidden="true">
        {data.map((d, i) => (
          <span key={d.date} className="flex-1 text-center">
            {i % 3 === 0 || i === data.length - 1 ? short(d.date) : ''}
          </span>
        ))}
      </div>

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-maroon-700">View as table</summary>
        <table className="mt-2 w-full max-w-xs text-left">
          <thead>
            <tr className="text-maroon-900/50">
              <th className="py-1 font-medium">Date</th>
              <th className="py-1 text-right font-medium">Registrations</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.date} className="border-t border-maroon-900/5">
                <td className="py-1">{short(d.date)}</td>
                <td className="py-1 text-right tabular-nums">{d.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

function GenderSplit({ gender }) {
  const f = gender.female || 0;
  const m = gender.male || 0;
  const total = f + m || 1;
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="text-2xl font-semibold text-maroon-800">Live profiles</h2>
      <p className="mb-5 text-sm text-maroon-900/55">Published and active, by gender</p>
      <div className="flex h-3 overflow-hidden rounded-full" aria-hidden="true">
        <div className="bg-maroon-500" style={{ width: `${(f / total) * 100}%` }} />
        <div className="w-[2px] bg-white" />
        <div className="bg-gold-400" style={{ width: `${(m / total) * 100}%` }} />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <dt className="flex items-center gap-2 text-sm text-maroon-900/60">
            <span className="size-2.5 rounded-full bg-maroon-500" /> Brides
          </dt>
          <dd className="font-serif text-3xl font-semibold text-maroon-800 tabular-nums">{nf.format(f)}</dd>
        </div>
        <div>
          <dt className="flex items-center gap-2 text-sm text-maroon-900/60">
            <span className="size-2.5 rounded-full bg-gold-400" /> Grooms
          </dt>
          <dd className="font-serif text-3xl font-semibold text-maroon-800 tabular-nums">{nf.format(m)}</dd>
        </div>
      </dl>
    </section>
  );
}

function Dashboard() {
  const { admin, can } = useAdmin();
  const [state, setState] = useState({ data: null, error: '' });
  const load = useCallback(() => {
    setState({ data: null, error: '' });
    adminApi
      .get('/stats')
      .then((r) => setState({ data: r.data, error: '' }))
      .catch((err) => setState({ data: null, error: errorMessage(err) }));
  }, []);
  useEffect(load, [load]);

  if (state.error) return <ErrorState message={state.error} onRetry={load} />;
  if (!state.data) return <PageLoader label="Loading dashboard…" />;
  const { users: u, profiles: p } = state.data;
  const link = (status) => (can('users:view') ? `/admin/users${status ? `?status=${status}` : ''}` : undefined);

  return (
    <div className="space-y-8">
      <PageHeader title="Dashboard" subtitle={`Signed in as ${admin.name} · ${admin.roleLabel}`} />

      <section aria-label="Members" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile label="Registered members" value={u.total} sub={`${nf.format(u.deleted)} deleted accounts excluded`} to={link()} />
        <Tile label="Active in last 7 days" value={u.activeLast7Days} sub={`of ${nf.format(u.active)} active accounts`} to={link('active')} />
        <Tile label="New registrations" value={u.newLast7Days} sub={`Last 7 days · ${nf.format(u.newLast30Days)} in 30 days`} />
        <Tile label="Awaiting OTP verification" value={u.pendingOtp} to={link('pending_verification')} />
      </section>

      {state.data.verifications && (
        <section aria-label="Verification" className="space-y-3">
          <h2 className="font-display text-xl font-semibold text-maroon-800">Profile verification</h2>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
            <Tile label="📩 Requested by member" value={state.data.verifications.requested ?? 0} sub="Waiting for a call" to={can('users:view') ? '/admin/users?verification=requested' : undefined} />
            <Tile label="⚪ Not verified" value={state.data.verifications.notStarted} to={can('users:view') ? '/admin/users?verification=none' : undefined} />
            <Tile label="🟡 In progress" value={state.data.verifications.inProgress} sub="Checking started" to={can('users:view') ? '/admin/users?verification=in_progress' : undefined} />
            <Tile label="🔵 Details verified" value={state.data.verifications.detailsVerified} sub="Contact, photo & details" to={can('users:view') ? '/admin/users?verification=details_verified' : undefined} />
            <Tile label="🟢 Consent verified" value={state.data.verifications.consentVerified} sub="Ready to marry, confirmed" to={can('users:view') ? '/admin/users?verification=consent_verified' : undefined} />
            <Tile label="⚠ Changed since verified" value={state.data.verifications.reviewNeeded} sub="Needs a re-check" to={can('users:view') ? '/admin/users?verification=review_needed' : undefined} />
          </div>
        </section>
      )}

      {state.data.engagement && (
        <section aria-label="Engagement" className="space-y-3">
          <h2 className="font-display text-xl font-semibold text-maroon-800">Interests &amp; contacts</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Tile label="💌 Interests sent" value={state.data.engagement.interestsSent} sub={`${nf.format(state.data.engagement.interestsSentLast7Days)} in the last 7 days`} />
            <Tile label="🔓 Contacts unlocked" value={state.data.engagement.contactsUnlocked} sub={`Accepted interests · ${nf.format(state.data.engagement.contactsUnlockedLast7Days)} in 7 days`} />
            <Tile label="📞 Calls made" value={state.data.engagement.calls} sub={`Call button taps · ${nf.format(state.data.engagement.callsLast7Days)} in 7 days`} />
          </div>
        </section>
      )}

      <section aria-label="Trust and safety" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile label="Published profiles" value={p.published} sub={`${nf.format(p.hidden)} hidden by their owners`} />
        <Tile label="ID-verified profiles" value={p.identityVerified} sub={`${nf.format(p.selfieVerified)} selfie-verified`} />
        <Tile label="🟡 Verification in progress" value={state.data.verifications?.inProgress ?? 0} sub={`${nf.format(state.data.verifications?.reviewNeeded ?? 0)} changed since verification`} to={can('users:view') ? '/admin/users?verification=in_progress' : undefined} />
        <Tile label="Open reports" pending={state.data.reports ? null : 'Phase 4'} value={state.data.reports?.open ?? 0} sub="Submitted or under review" to={can('reports:manage') ? '/admin/reports' : undefined} />
        <Tile label="Suspended" value={u.suspended} to={link('suspended')} />
        <Tile label="Restricted" value={u.restricted} to={link('restricted')} />
        <Tile label="Banned" value={u.banned} to={link('banned')} />
        <Tile label="Paid subscriptions" pending={state.data.subscriptions ? null : 'Phase 5'} value={0} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <RegistrationsChart data={state.data.registrations} />
        <GenderSplit gender={state.data.gender} />
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  return (
    <RequirePermission perm="dashboard:view">
      <Dashboard />
    </RequirePermission>
  );
}
