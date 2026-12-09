import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errorMessage } from '../lib/api';
import { label } from '../lib/format';
import { EmptyState, ErrorState, PageLoader, cx } from '../components/ui';

const STATUS_STYLE = {
  submitted: 'bg-slate-100 text-slate-700 ring-slate-200',
  under_review: 'bg-amber-50 text-amber-800 ring-amber-200',
  action_taken: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  rejected: 'bg-slate-100 text-slate-600 ring-slate-200',
  closed: 'bg-slate-100 text-slate-600 ring-slate-200',
};
const STATUS_HELP = {
  submitted: 'Received — waiting for a moderator.',
  under_review: 'A moderator is looking into this.',
  action_taken: 'We took action on this account.',
  rejected: "We reviewed this and didn't find a policy breach.",
  closed: 'This report is closed.',
};

export default function MyReports() {
  const [state, setState] = useState({ items: null, error: '' });
  const load = useCallback(() => {
    api
      .get('/reports/mine')
      .then((r) => setState({ items: r.data.items, error: '' }))
      .catch((err) => setState({ items: null, error: errorMessage(err) }));
  }, []);
  useEffect(load, [load]);

  if (state.error) return <ErrorState message={state.error} onRetry={load} />;
  if (!state.items) return <PageLoader />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-4xl font-semibold text-maroon-800">My reports</h1>
        <p className="text-maroon-900/60">Reports are confidential — the member is never told who reported them.</p>
      </div>
      {state.items.length === 0 ? (
        <EmptyState title="No reports" body="If something on a profile, photo or message feels wrong, use the Report option on that page. Our team reviews every report." />
      ) : (
        <ul className="space-y-3">
          {state.items.map((r) => (
            <li key={r.reportId} className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="font-mono text-xs text-maroon-900/50">{r.reportId}</p>
                <p className="mt-0.5 font-medium text-maroon-900">
                  {label(r.category)} · {r.context === 'photo' ? 'photo of ' : ''}
                  {r.reportedProfileCode ? (
                    <Link to={`/profiles/${r.reportedProfileCode}`} className="text-maroon-700 hover:underline">
                      {r.reportedName}
                    </Link>
                  ) : (
                    r.reportedName
                  )}
                </p>
                <p className="text-sm text-maroon-900/55">{r.resolution || STATUS_HELP[r.status]}</p>
                <p className="mt-1 text-xs text-maroon-900/45">Submitted {new Date(r.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</p>
              </div>
              <span className={cx('self-start rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1', STATUS_STYLE[r.status])}>{label(r.status)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
