import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import adminApi from '../../lib/adminApi';
import { errorMessage } from '../../lib/api';
import { PageHeader, RequirePermission, StatusBadge, fmtDate } from '../../components/admin/AdminLayout';
import { VerificationBadges } from '../../components/Badges';
import { VerificationStageBadge } from '../../components/VerificationStage';
import { Button, ErrorState } from '../../components/ui';
import { AddMemberModal } from '../../components/admin/AddMemberModal';
import { useAdmin } from '../../context/AdminAuthContext';

const STATUSES = [
  ['', 'All (except deleted)'],
  ['active', 'Active'],
  ['pending_verification', 'Pending OTP'],
  ['restricted', 'Restricted'],
  ['suspended', 'Suspended'],
  ['banned', 'Banned'],
  ['deactivated', 'Deactivated'],
  ['deleted', 'Deleted'],
];
const LIMIT = 25;

function Users() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const status = params.get('status') || '';
  const gender = params.get('gender') || '';
  const from = params.get('from') || '';
  const to = params.get('to') || '';
  const verification = params.get('verification') || '';
  const page = Number(params.get('page')) || 1;
  const [draft, setDraft] = useState(q);
  const [adding, setAdding] = useState(false);
  const { can } = useAdmin();
  const [state, setState] = useState({ loading: true, items: [], total: 0, hasMore: false, error: '' });

  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    adminApi
      .get('/users', { params: { q: q || undefined, status: status || undefined, gender: gender || undefined, from: from || undefined, to: to || undefined, verification: verification || undefined, page, limit: LIMIT } })
      .then((r) => setState({ loading: false, ...r.data, error: '' }))
      .catch((err) => setState((s) => ({ ...s, loading: false, error: errorMessage(err) })));
  }, [q, status, gender, from, to, verification, page]);
  useEffect(load, [load]);

  // Debounced search
  useEffect(() => {
    if (draft === q) return undefined;
    const t = setTimeout(() => setParams((p) => {
      const next = new URLSearchParams(p);
      if (draft) next.set('q', draft); else next.delete('q');
      next.delete('page');
      return next;
    }), 350);
    return () => clearTimeout(t);
  }, [draft, q, setParams]);

  const setParam = (k, v) =>
    setParams((p) => {
      const next = new URLSearchParams(p);
      if (v) next.set(k, v); else next.delete(k);
      if (k !== 'page') next.delete('page');
      return next;
    });

  return (
    <div>
      <PageHeader
        title="Members"
        subtitle={state.loading ? 'Loading…' : `${state.total.toLocaleString('en-IN')} matching members`}
        actions={can('users:create') && <Button onClick={() => setAdding(true)}>+ Add member</Button>}
      />
      {adding && <AddMemberModal onClose={() => setAdding(false)} onCreated={load} />}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <label className="flex-1">
          <span className="sr-only">Search members</span>
          <input className="input" type="search" placeholder="Search name, email, mobile or profile ID (e.g. KN001)" value={draft} onChange={(e) => setDraft(e.target.value)} />
        </label>
        <label>
          <span className="sr-only">Brides or grooms</span>
          <select className="input sm:w-40" value={gender} onChange={(e) => setParam('gender', e.target.value)}>
            <option value="">Brides &amp; grooms</option>
            <option value="female">Brides</option>
            <option value="male">Grooms</option>
          </select>
        </label>
        <label>
          <span className="sr-only">Filter by status</span>
          <select className="input sm:w-56" value={status} onChange={(e) => setParam('status', e.target.value)}>
            {STATUSES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Filter by verification</span>
          <select className="input sm:w-60" value={verification} onChange={(e) => setParam('verification', e.target.value)}>
            <option value="">All verification stages</option>
            <option value="none">⚪ Not verified</option>
            <option value="in_progress">🟡 In progress</option>
            <option value="details_verified">🔵 Details verified</option>
            <option value="consent_verified">🟢 Consent verified</option>
            <option value="review_needed">⚠ Changed since verification</option>
            <option value="requested">📩 Member requested verification</option>
          </select>
        </label>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-maroon-900/60">Joined from</span>
          <input type="date" className="input w-44 py-2" value={from} max={to || undefined} onChange={(e) => setParam('from', e.target.value)} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-maroon-900/60">Joined to</span>
          <input type="date" className="input w-44 py-2" value={to} min={from || undefined} onChange={(e) => setParam('to', e.target.value)} />
        </label>
        {[
          ['Today', 0],
          ['Last 7 days', 6],
          ['Last 30 days', 29],
        ].map(([label, days]) => (
          <button
            key={label}
            type="button"
            className="rounded-lg px-3 py-2 font-medium text-maroon-700 ring-1 ring-maroon-900/10 hover:bg-maroon-50"
            onClick={() => {
              const ist = (d) => new Date(d.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);
              const now = new Date();
              setParams((p) => {
                const n = new URLSearchParams(p);
                n.set('from', ist(new Date(now.getTime() - days * 86400e3)));
                n.set('to', ist(now));
                n.delete('page');
                return n;
              });
            }}
          >
            {label}
          </button>
        ))}
        {(from || to || gender || status || verification || q) && (
          <button type="button" className="rounded-lg px-3 py-2 text-maroon-900/60 hover:text-maroon-800" onClick={() => { setDraft(''); setParams({}); }}>
            Clear filters
          </button>
        )}
      </div>

      {state.error ? (
        <ErrorState message={state.error} onRetry={load} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="border-b border-maroon-900/10 text-xs tracking-wide text-maroon-900/50 uppercase">
              <tr>
                <th className="px-4 py-3 font-medium">Member</th>
                <th className="px-4 py-3 font-medium">Contact</th>
                <th className="px-4 py-3 font-medium">Profile</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Joined</th>
                <th className="px-4 py-3 font-medium">Last active</th>
              </tr>
            </thead>
            <tbody aria-busy={state.loading}>
              {state.loading && !state.items.length
                ? Array.from({ length: 6 }, (_, i) => (
                    <tr key={i} className="border-b border-maroon-900/5">
                      <td colSpan={6} className="px-4 py-4">
                        <div className="h-4 w-2/3 animate-pulse rounded bg-sand" />
                      </td>
                    </tr>
                  ))
                : state.items.map((u) => (
                    <tr key={u.id} className="border-b border-maroon-900/5 transition hover:bg-gold-50/50">
                      <td className="px-4 py-3">
                        <Link to={`/admin/users/${u.id}`} className="font-medium text-maroon-800 hover:underline">
                          {u.fullName}
                        </Link>
                        <p className="text-xs text-maroon-900/50">
                          {u.gender === 'female' ? 'Bride' : 'Groom'} · {u.age} yrs · {u.city || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-maroon-900/70">
                        <p>{u.email || <span className="italic opacity-60">No email</span>}</p>
                        <p>{u.mobile}</p>
                      </td>
                      <td className="px-4 py-3">
                        {u.profile ? (
                          <>
                            <p className="font-mono text-xs">{u.profile.profileCode}</p>
                            <p className="text-xs text-maroon-900/50">
                              {u.profile.isPublished ? 'Published' : 'Draft'} · {u.profile.completeness}%{u.profile.hidden ? ' · Hidden' : ''}
                            </p>
                            <div className="mt-1 flex flex-wrap gap-1">
                              {u.profile.verificationStage && u.profile.verificationStage !== 'none' ? <VerificationStageBadge stage={u.profile.verificationStage} compact /> : <span className="text-xs text-maroon-900/40">Not verified</span>}
                              {u.profile.verificationRequested && u.profile.verificationStage !== 'consent_verified' && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-800 ring-1 ring-sky-200">📩 Requested</span>}
                              {u.profile.reviewNeeded && <span className="rounded-full bg-orange-50 px-2 py-0.5 text-xs font-medium text-orange-800 ring-1 ring-orange-200" title="Member changed details or photos after verification">⚠ Changed</span>}
                            </div>
                          </>
                        ) : (
                          <span className="text-xs text-maroon-900/40">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={u.status} />
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap text-maroon-900/70">{fmtDate(u.createdAt)}</td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap text-maroon-900/70">{fmtDate(u.lastActiveAt)}</td>
                    </tr>
                  ))}
              {!state.loading && !state.items.length && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-maroon-900/55">
                    No members match this search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {(page > 1 || state.hasMore) && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setParam('page', String(page - 1))}>
            ← Previous
          </Button>
          <span className="text-maroon-900/55">Page {page}</span>
          <Button variant="outline" size="sm" disabled={!state.hasMore} onClick={() => setParam('page', String(page + 1))}>
            Next →
          </Button>
        </div>
      )}
    </div>
  );
}

export default function AdminUsers() {
  return (
    <RequirePermission perm="users:view">
      <Users />
    </RequirePermission>
  );
}
