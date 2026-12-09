import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api, { errorMessage } from '../lib/api';
import { countsChanged, markNotificationsRead, useCounts } from '../lib/notifications';
import { TabCount } from '../components/TabCount';
import { CardGrid, CardSkeleton, ProfileCard } from '../components/ProfileCard';
import { EmptyState, ErrorState, cx } from '../components/ui';

const TABS = [
  ['mine', 'My saved'],
  ['me', 'Shortlisted you'],
];

export default function Saved() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'me' ? 'me' : 'mine';
  const counts = useCounts();
  const [state, setState] = useState({ items: null, error: '' });
  const [removing, setRemoving] = useState('');
  const removeSaved = async (code) => {
    setRemoving(code);
    try {
      await api.delete(`/shortlist/${code}`);
      setState((s) => ({ ...s, items: s.items.filter((x) => x.profileCode !== code) }));
      countsChanged();
    } catch (err) {
      setState((s) => ({ ...s, error: errorMessage(err) }));
    } finally {
      setRemoving('');
    }
  };
  const load = useCallback(() => {
    setState({ items: null, error: '' });
    api
      .get(tab === 'me' ? '/shortlist/me' : '/shortlist')
      .then((r) => setState({ items: r.data.items, error: '' }))
      .catch((err) => setState({ items: null, error: errorMessage(err) }));
    if (tab === 'me') markNotificationsRead({ type: 'shortlisted' });
  }, [tab]);
  useEffect(load, [load]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl font-bold text-maroon-600">Saved profiles</h1>
        <p className="text-maroon-900/60">
          {tab === 'me' ? 'Members who shortlisted your profile — send them an interest if you like them too.' : `Profiles you've saved with ♡. Your "Saved profiles only" photos are visible to these members.`}
        </p>
      </div>
      <div className="flex gap-2" role="tablist">
        {TABS.map(([k, l]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setParams(k === 'me' ? { tab: 'me' } : {})}
            className={cx('rounded-xl px-4 py-2 text-sm font-medium transition', tab === k ? 'bg-maroon-600 text-white' : 'text-maroon-800 ring-1 ring-maroon-900/15 hover:bg-maroon-50')}
          >
            {l}
            <TabCount active={tab === k} total={k === 'me' ? counts?.totals?.savedMe : counts?.totals?.saved} fresh={k === 'me' ? counts?.byType?.shortlisted : 0} />
          </button>
        ))}
      </div>
      {state.error ? (
        <ErrorState message={state.error} onRetry={load} />
      ) : !state.items ? (
        <CardGrid>
          {Array.from({ length: 4 }, (_, i) => (
            <CardSkeleton key={i} />
          ))}
        </CardGrid>
      ) : state.items.length ? (
        <CardGrid>
          {state.items.map((p) =>
            tab === 'mine' ? (
              <div key={p.profileCode} className="flex flex-col gap-2">
                <ProfileCard p={p} />
                <button
                  type="button"
                  onClick={() => removeSaved(p.profileCode)}
                  disabled={removing === p.profileCode}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-maroon-600/30 bg-white py-2 text-sm font-medium text-maroon-700 transition hover:bg-maroon-50 disabled:opacity-60"
                >
                  <span aria-hidden="true">✕</span> {removing === p.profileCode ? 'Removing…' : 'Remove from saved'}
                </button>
              </div>
            ) : (
              <ProfileCard key={p.profileCode} p={p} />
            )
          )}
        </CardGrid>
      ) : tab === 'me' ? (
        <EmptyState title="No one has shortlisted you yet" body="A complete profile with a good photo gets noticed more often." action={<Link to="/profile/setup" className="font-medium text-maroon-700 hover:underline">Improve my profile</Link>} />
      ) : (
        <EmptyState
          title="No saved profiles yet"
          body="Open a profile and tap ♡ Shortlist to keep it here."
          action={
            <Link to="/discover" className="font-medium text-maroon-700 hover:underline">
              Discover matches
            </Link>
          }
        />
      )}
    </div>
  );
}
