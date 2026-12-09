import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import adminApi from '../../lib/adminApi';
import { errorMessage } from '../../lib/api';
import { PageHeader, RequirePermission, fmtDate } from '../../components/admin/AdminLayout';
import { Button, ErrorState } from '../../components/ui';

const ACTION_FILTERS = [
  ['', 'All actions'],
  ['user.', 'All member actions'],
  ['user.view', 'Member record viewed'],
  ['user.warn', 'Warnings'],
  ['user.restrict', 'Restrictions'],
  ['user.suspend', 'Suspensions'],
  ['user.ban', 'Bans'],
  ['user.restore', 'Restorations'],
  ['user.delete', 'Deletions'],
  ['user.password_reset', 'Password resets'],
  ['user.create', 'Accounts created by staff'],
  ['report.', 'All report actions'],
  ['photo.', 'Photo hidden / restored'],
  ['admin.', 'All admin-team actions'],
  ['admin.login', 'Admin logins'],
];
const LABEL = Object.fromEntries(ACTION_FILTERS.filter(([k]) => k && !k.endsWith('.')));
Object.assign(LABEL, { 'admin.create': 'Admin added', 'admin.update': 'Admin changed', 'admin.password_change': 'Admin password changed' });

function describeMeta(a) {
  const m = a.metadata || {};
  if (m.previousStatus) return `${m.previousStatus} → ${m.newStatus}${m.until ? ` (until ${fmtDate(m.until)})` : ''}`;
  if (m.before) return Object.keys(m.after).filter((k) => m.before[k] !== m.after[k]).map((k) => `${k}: ${m.before[k]} → ${m.after[k]}`).join(', ');
  if (m.role) return `role: ${m.role}`;
  return '';
}

function Audit() {
  const [params, setParams] = useSearchParams();
  const action = params.get('action') || '';
  const targetId = params.get('targetId') || '';
  const page = Number(params.get('page')) || 1;
  const [state, setState] = useState({ loading: true, items: [], total: 0, hasMore: false, error: '' });

  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    adminApi
      .get('/audit-logs', { params: { action: action || undefined, targetId: targetId || undefined, page, limit: 50 } })
      .then((r) => setState({ loading: false, ...r.data, error: '' }))
      .catch((err) => setState((s) => ({ ...s, loading: false, error: errorMessage(err) })));
  }, [action, targetId, page]);
  useEffect(load, [load]);

  const set = (k, v) =>
    setParams((p) => {
      const n = new URLSearchParams(p);
      if (v) n.set(k, v); else n.delete(k);
      if (k !== 'page') n.delete('page');
      return n;
    });

  return (
    <div>
      <PageHeader title="Audit log" subtitle="Append-only record of every admin action. Entries cannot be edited or deleted." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label>
          <span className="sr-only">Filter by action</span>
          <select className="input w-64" value={action} onChange={(e) => set('action', e.target.value)}>
            {ACTION_FILTERS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        {targetId && (
          <span className="inline-flex items-center gap-2 rounded-full bg-gold-100 px-3 py-1 text-sm text-maroon-800">
            One member only
            <button onClick={() => set('targetId', '')} aria-label="Clear member filter" className="text-maroon-600">
              ×
            </button>
          </span>
        )}
        <span className="text-sm text-maroon-900/55">{state.loading ? 'Loading…' : `${state.total.toLocaleString('en-IN')} entries`}</span>
      </div>

      {state.error ? (
        <ErrorState message={state.error} onRetry={load} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="border-b border-maroon-900/10 text-xs tracking-wide text-maroon-900/50 uppercase">
              <tr>
                <th className="px-4 py-3 font-medium">When</th>
                <th className="px-4 py-3 font-medium">Admin</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Target</th>
                <th className="px-4 py-3 font-medium">Reason / details</th>
              </tr>
            </thead>
            <tbody aria-busy={state.loading}>
              {state.items.map((a) => (
                <tr key={a.id} className="border-b border-maroon-900/5 align-top">
                  <td className="px-4 py-3 text-xs whitespace-nowrap text-maroon-900/70">{fmtDate(a.createdAt, true)}</td>
                  <td className="px-4 py-3">
                    <p className="text-maroon-900">{a.actorEmail}</p>
                    <p className="text-xs text-maroon-900/50">{a.actorRole}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-sand px-1.5 py-0.5 font-mono text-xs">{a.action}</span>
                    {LABEL[a.action] && <p className="mt-1 text-xs text-maroon-900/55">{LABEL[a.action]}</p>}
                  </td>
                  <td className="px-4 py-3">
                    {a.targetType === 'user' && a.targetId ? (
                      <Link to={`/admin/users/${a.targetId}`} className="font-medium text-maroon-700 hover:underline">
                        {a.targetLabel || 'Member'}
                      </Link>
                    ) : (
                      <span>{a.targetLabel || a.targetType}</span>
                    )}
                  </td>
                  <td className="max-w-sm px-4 py-3 text-maroon-900/80">
                    {a.reason && <p>{a.reason}</p>}
                    {describeMeta(a) && <p className="text-xs text-maroon-900/50">{describeMeta(a)}</p>}
                  </td>
                </tr>
              ))}
              {!state.loading && !state.items.length && (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-maroon-900/55">
                    No audit entries match.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {(page > 1 || state.hasMore) && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => set('page', String(page - 1))}>
            ← Newer
          </Button>
          <span className="text-maroon-900/55">Page {page}</span>
          <Button variant="outline" size="sm" disabled={!state.hasMore} onClick={() => set('page', String(page + 1))}>
            Older →
          </Button>
        </div>
      )}
    </div>
  );
}

export default function AdminAudit() {
  return (
    <RequirePermission perm="audit:view">
      <Audit />
    </RequirePermission>
  );
}
