import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import adminApi from '../../lib/adminApi';
import { errorMessage } from '../../lib/api';
import { PageHeader, RequirePermission, StatusBadge, fmtDate } from '../../components/admin/AdminLayout';
import { ErrorState, PageLoader, cx } from '../../components/ui';

function Banned() {
  const [state, setState] = useState({ data: null, error: '' });
  const load = useCallback(() => {
    adminApi
      .get('/banned')
      .then((r) => setState({ data: r.data, error: '' }))
      .catch((err) => setState({ data: null, error: errorMessage(err) }));
  }, []);
  useEffect(load, [load]);

  if (state.error) return <ErrorState message={state.error} onRetry={load} />;
  if (!state.data) return <PageLoader />;
  const { items, totalAttempts } = state.data;

  return (
    <div>
      <PageHeader
        title="Banned accounts"
        subtitle="Banned members can't register again with the same email or mobile. Blocked attempts are counted here."
        actions={
          <div className="rounded-xl bg-white px-4 py-2 text-sm ring-1 ring-maroon-900/10">
            <span className="font-semibold text-maroon-800">{items.length}</span> banned · <span className={cx('font-semibold', totalAttempts ? 'text-red-700' : 'text-maroon-800')}>{totalAttempts}</span> blocked
            re-registration attempts
          </div>
        }
      />
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="border-b border-maroon-900/10 text-xs tracking-wide text-maroon-900/50 uppercase">
            <tr>
              <th className="px-4 py-3 font-medium">Member</th>
              <th className="px-4 py-3 font-medium">Reason</th>
              <th className="px-4 py-3 font-medium">Banned</th>
              <th className="px-4 py-3 font-medium">Blocked identifiers</th>
              <th className="px-4 py-3 font-medium">Re-registration attempts</th>
            </tr>
          </thead>
          <tbody>
            {items.map((b) => (
              <tr key={b.userId} className={cx('border-b border-maroon-900/5 align-top', b.attempts > 0 && 'bg-red-50/40')}>
                <td className="px-4 py-3">
                  <Link to={`/admin/users/${b.userId}`} className="font-medium text-maroon-800 hover:underline">
                    {b.fullName}
                  </Link>
                  <p className="mt-0.5 flex items-center gap-2 text-xs text-maroon-900/50">
                    {b.profileCode && <span className="font-mono">{b.profileCode}</span>}
                    {b.gender && <span>{b.gender === 'female' ? 'Bride' : 'Groom'}</span>}
                    <StatusBadge status={b.status} />
                  </p>
                </td>
                <td className="max-w-xs px-4 py-3 text-maroon-900/80">{b.reason || '—'}</td>
                <td className="px-4 py-3 text-xs text-maroon-900/70">
                  {fmtDate(b.bannedAt, true)}
                  {b.bannedBy && <p className="text-maroon-900/45">by {b.bannedBy}</p>}
                </td>
                <td className="px-4 py-3 text-xs text-maroon-900/70">{b.blocks.map((k) => (k === 'email' ? 'Email' : 'Mobile')).join(' + ')}</td>
                <td className="px-4 py-3">
                  {b.attempts ? (
                    <>
                      <span className="font-semibold text-red-700">{b.attempts}</span>
                      <p className="text-xs text-maroon-900/50">last {fmtDate(b.lastAttemptAt, true)}</p>
                    </>
                  ) : (
                    <span className="text-maroon-900/40">None</span>
                  )}
                </td>
              </tr>
            ))}
            {!items.length && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-maroon-900/55">
                  No banned accounts.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-maroon-900/45">Only one-way hashes of the email and mobile are kept — the raw details are not stored. Restoring a member removes the block.</p>
    </div>
  );
}

export default function AdminBanned() {
  return (
    <RequirePermission perm="users:view">
      <Banned />
    </RequirePermission>
  );
}
