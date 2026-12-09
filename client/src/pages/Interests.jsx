import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api, { errorMessage } from '../lib/api';
import { countsChanged, markNotificationsRead, useCounts } from '../lib/notifications';
import { TabCount } from '../components/TabCount';
import { PhotoFrame } from '../components/ProfileCard';
import { CallButton } from '../components/InterestActions';
import { Button, EmptyState, ErrorState, PageLoader, cx } from '../components/ui';

const TABS = [
  ['received', 'Received'],
  ['sent', 'Sent'],
  ['connections', 'Connections'],
];
const EMPTY = {
  received: ['No new interests', 'When someone sends you an interest, it appears here for you to accept or decline.'],
  sent: ['No pending interests', 'Open a profile you like and tap 💌 Send Interest.'],
  connections: ['No connections yet', 'When an interest is accepted, you can call each other from here.'],
};

function Row({ it, box, onAction }) {
  const p = it.profile;
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [error, setError] = useState('');
  const act = async (fn) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      onAction();
      countsChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
      <Link to={`/profiles/${p.profileCode}`} className="flex min-w-0 flex-1 items-center gap-4">
        <span className="size-20 shrink-0 overflow-hidden rounded-xl">
          <PhotoFrame photo={p.photo} name={p.displayName} gender={p.gender} compact />
        </span>
        <span className="min-w-0">
          <span className="block font-semibold text-ink">
            {p.displayName}, {p.age} <span className="font-mono text-xs font-normal text-maroon-900/45">{p.profileCode}</span>
          </span>
          <span className="block truncate text-sm text-maroon-900/65">{[p.occupation, p.city].filter(Boolean).join(' · ')}</span>
          {it.message && <span className="mt-1 block truncate text-sm text-maroon-900/80 italic">“{it.message}”</span>}
        </span>
      </Link>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {box === 'received' && (
          <>
            <Button size="sm" loading={busy} onClick={() => act(() => api.post(`/interests/${it.id}/respond`, { action: 'accept' }))}>
              Accept
            </Button>
            <Button size="sm" variant="outline" loading={busy} onClick={() => act(() => api.post(`/interests/${it.id}/respond`, { action: 'decline' }))}>
              Decline
            </Button>
          </>
        )}
        {box === 'sent' &&
          (it.status === 'declined' ? (
            <span className="rounded-lg bg-sand px-3 py-1.5 text-sm text-maroon-900/60">Declined</span>
          ) : (
            <>
              <span className="text-sm text-maroon-900/60">Waiting for reply</span>
              <Button size="sm" variant="ghost" loading={busy} onClick={() => act(() => api.post(`/interests/${it.id}/withdraw`))}>
                Withdraw
              </Button>
            </>
          ))}
        {box === 'connections' &&
          (confirmRemove ? (
            <span className="flex flex-wrap items-center gap-2 rounded-xl bg-red-50 px-3 py-1.5 text-sm text-red-800 ring-1 ring-red-200">
              Remove {p.displayName.split(' ')[0]}? You'll stop seeing each other's number.
              <Button size="sm" variant="danger" loading={busy} onClick={() => act(() => api.post(`/interests/${it.id}/remove`))}>
                Yes, remove
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(false)}>
                Cancel
              </Button>
            </span>
          ) : (
            <>
              <CallButton mobile={it.mobile} code={p.profileCode} size="sm" />
              <Button size="sm" variant="ghost" className="text-red-700" onClick={() => setConfirmRemove(true)}>
                Remove connection
              </Button>
            </>
          ))}
        {error && <p className="w-full text-sm text-red-600">{error}</p>}
      </div>
    </li>
  );
}

export default function Interests() {
  const [params, setParams] = useSearchParams();
  const box = TABS.some(([k]) => k === params.get('box')) ? params.get('box') : 'received';
  const counts = useCounts();
  const [state, setState] = useState({ items: null, error: '' });
  const load = useCallback(() => {
    setState((s) => ({ ...s, items: null, error: '' }));
    api
      .get('/interests', { params: { box } })
      .then((r) => setState({ items: r.data.items, error: '' }))
      .catch((err) => setState({ items: null, error: errorMessage(err) }));
  }, [box]);
  useEffect(load, [load]);
  useEffect(() => {
    if (box === 'received') markNotificationsRead({ type: 'interest_received' });
    if (box === 'connections') markNotificationsRead({ type: 'interest_accepted' });
  }, [box]);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-4xl font-bold text-maroon-600">Interests</h1>
        <p className="text-maroon-900/60">Accept an interest to connect — connected members can see each other's mobile number and call.</p>
      </div>
      <div className="flex gap-2" role="tablist">
        {TABS.map(([k, l]) => (
          <button
            key={k}
            role="tab"
            aria-selected={box === k}
            onClick={() => setParams({ box: k })}
            className={cx('rounded-xl px-4 py-2 text-sm font-medium transition', box === k ? 'bg-maroon-600 text-white' : 'text-maroon-800 ring-1 ring-maroon-900/15 hover:bg-maroon-50')}
          >
            {l}
            <TabCount active={box === k} total={counts?.totals?.[k]} fresh={k === 'received' ? counts?.byType?.interest_received : k === 'connections' ? counts?.byType?.interest_accepted : 0} />
          </button>
        ))}
      </div>
      {state.error ? (
        <ErrorState message={state.error} onRetry={load} />
      ) : !state.items ? (
        <PageLoader />
      ) : state.items.length ? (
        <ul className="space-y-3">
          {state.items.map((it) => (
            <Row key={it.id} it={it} box={box} onAction={load} />
          ))}
        </ul>
      ) : (
        <EmptyState title={EMPTY[box][0]} body={EMPTY[box][1]} action={<Link to="/discover" className="font-medium text-maroon-700 hover:underline">Discover matches</Link>} />
      )}
    </div>
  );
}
