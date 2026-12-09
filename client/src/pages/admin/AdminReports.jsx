import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import adminApi from '../../lib/adminApi';
import { errorMessage } from '../../lib/api';
import { label } from '../../lib/format';
import { PageHeader, RequirePermission, StatusBadge, fmtDate } from '../../components/admin/AdminLayout';
import { Button, ErrorState, cx } from '../../components/ui';

export const REPORT_STATUS_STYLE = {
  submitted: 'bg-slate-100 text-slate-700 ring-slate-200',
  under_review: 'bg-amber-50 text-amber-800 ring-amber-200',
  action_taken: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  rejected: 'bg-slate-100 text-slate-600 ring-slate-200',
  closed: 'bg-slate-100 text-slate-600 ring-slate-200',
};
export const ReportStatus = ({ status }) => (
  <span className={cx('inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1', REPORT_STATUS_STYLE[status])}>{label(status)}</span>
);
const CATEGORIES = ['fake_profile', 'impersonation', 'incorrect_identity', 'stolen_photos', 'inappropriate_photos', 'harassment', 'fraud_scam', 'suspicious_behaviour', 'underage', 'spam', 'other'];

function Reports() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || 'open';
  const category = params.get('category') || '';
  const page = Number(params.get('page')) || 1;
  const [state, setState] = useState({ loading: true, items: [], total: 0, hasMore: false, error: '' });

  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    const q = { page, limit: 25, category: category || undefined };
    if (status === 'open') q.open = 'true';
    else if (status !== 'all') q.status = status;
    adminApi
      .get('/reports', { params: q })
      .then((r) => setState({ loading: false, ...r.data, error: '' }))
      .catch((err) => setState((s) => ({ ...s, loading: false, error: errorMessage(err) })));
  }, [status, category, page]);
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
      <PageHeader title="Reports" subtitle="Every report is reviewed by a person. Repeated reports are flagged for priority — never actioned automatically." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label>
          <span className="sr-only">Status</span>
          <select className="input w-52" value={status} onChange={(e) => set('status', e.target.value)}>
            <option value="open">Open (needs review)</option>
            <option value="submitted">Submitted</option>
            <option value="under_review">Under review</option>
            <option value="action_taken">Action taken</option>
            <option value="rejected">Rejected</option>
            <option value="closed">Closed</option>
            <option value="all">All</option>
          </select>
        </label>
        <label>
          <span className="sr-only">Category</span>
          <select className="input w-60" value={category} onChange={(e) => set('category', e.target.value)}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {label(c)}
              </option>
            ))}
          </select>
        </label>
        <span className="text-sm text-maroon-900/55">{state.loading ? 'Loading…' : `${state.total} reports`}</span>
      </div>

      {state.error ? (
        <ErrorState message={state.error} onRetry={load} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="border-b border-maroon-900/10 text-xs tracking-wide text-maroon-900/50 uppercase">
              <tr>
                <th className="px-4 py-3 font-medium">Report</th>
                <th className="px-4 py-3 font-medium">Reason</th>
                <th className="px-4 py-3 font-medium">Reported member</th>
                <th className="px-4 py-3 font-medium">Reporter</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Submitted</th>
              </tr>
            </thead>
            <tbody aria-busy={state.loading}>
              {state.items.map((r) => (
                <tr key={r.id} className={cx('border-b border-maroon-900/5 transition hover:bg-gold-50/50', r.flagged && 'bg-red-50/40')}>
                  <td className="px-4 py-3">
                    <Link to={`/admin/reports/${r.id}`} className="font-mono text-xs font-semibold text-maroon-700 hover:underline">
                      {r.reportId}
                    </Link>
                    <p className="text-xs text-maroon-900/50">
                      {r.context === 'photo' ? 'Photo' : 'Profile'}
                      {r.evidenceCount > 0 && ` · ${r.evidenceCount} screenshot${r.evidenceCount > 1 ? 's' : ''}`}
                    </p>
                  </td>
                  <td className="px-4 py-3">{label(r.category)}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-maroon-900">{r.reported.name || 'Deleted member'}</p>
                    <p className="flex items-center gap-2 text-xs text-maroon-900/50">
                      <span className="font-mono">{r.reported.profileCode}</span>
                      {r.reported.status && <StatusBadge status={r.reported.status} />}
                    </p>
                    {r.flagged && (
                      <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                        <span aria-hidden="true">⚑</span> {r.openReportsAgainst} open reports from multiple members
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-maroon-900/75">{r.reporter.name}</td>
                  <td className="px-4 py-3">
                    <ReportStatus status={r.status} />
                  </td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap text-maroon-900/65">{fmtDate(r.createdAt, true)}</td>
                </tr>
              ))}
              {!state.loading && !state.items.length && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-maroon-900/55">
                    No reports here. 🎉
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
            ← Previous
          </Button>
          <span className="text-maroon-900/55">Page {page}</span>
          <Button variant="outline" size="sm" disabled={!state.hasMore} onClick={() => set('page', String(page + 1))}>
            Next →
          </Button>
        </div>
      )}
    </div>
  );
}

export default function AdminReports() {
  return (
    <RequirePermission perm="reports:manage">
      <Reports />
    </RequirePermission>
  );
}
