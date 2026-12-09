import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api, { errorMessage } from '../lib/api';
import { useOptions } from '../context/OptionsContext';
import { CardSkeleton, ProfileCard } from '../components/ProfileCard';
import { Button, EmptyState, ErrorState, SelectInput, TextInput, Toggle, cx } from '../components/ui';
import { ageOptions, heightLabel, heightOptions, label, toOptions } from '../lib/format';
import { DOSHAM, NAKSHATRA, RASI, nakshatraOptions, rasiOptions } from '../lib/horoscope';

const LIMIT = 12;
const PROFILE_ID = /^kn[0-9a-z]{3,}$/i;
// Every filter lives in the URL, so a search can be bookmarked and survives back/forward.
const KEYS = ['text', 'ageMin', 'ageMax', 'heightMin', 'heightMax', 'religion', 'community', 'motherTongue', 'maritalStatus', 'education', 'city', 'nakshatra', 'rasi', 'dosham', 'withPhoto', 'mustHaves', 'sort'];
const FILTER_KEYS = KEYS.filter((k) => !['text', 'sort'].includes(k));

const read = (params) => Object.fromEntries(KEYS.map((k) => [k, params.get(k) || '']));
const clean = (f) => Object.fromEntries(Object.entries(f).filter(([, v]) => v !== '' && v != null && v !== false));

/** Turns the form into the API query: the search box is a Profile ID if it looks like one, otherwise a name. */
function toQuery(f, page) {
  const { text, withPhoto, mustHaves, ...rest } = f;
  const q = { ...clean(rest), page, limit: LIMIT, mustHaves: mustHaves === 'true' ? 'true' : 'false' };
  const t = text.trim();
  if (t) q[PROFILE_ID.test(t) ? 'profileId' : 'name'] = t;
  if (withPhoto === 'true') q.withPhoto = 'true';
  if (!q.sort) q.sort = 'recent';
  return q;
}

/** Human labels for the active-filter chips above the results. */
function chipLabel(k, v) {
  switch (k) {
    case 'ageMin':
      return `Age ≥ ${v}`;
    case 'ageMax':
      return `Age ≤ ${v}`;
    case 'heightMin':
      return `Height ≥ ${heightLabel(Number(v)).split(' · ')[0]}`;
    case 'heightMax':
      return `Height ≤ ${heightLabel(Number(v)).split(' · ')[0]}`;
    case 'nakshatra':
      return `Star: ${NAKSHATRA[v]?.[1] || v}`;
    case 'rasi':
      return `Rasi: ${RASI[v]?.en || v}`;
    case 'dosham':
      return `Dosham: ${DOSHAM[v] || v}`;
    case 'withPhoto':
      return 'With photo';
    case 'mustHaves':
      return 'My must-haves';
    case 'community':
    case 'city':
      return v;
    default:
      return label(v);
  }
}

function Group({ title, icon, open = true, children }) {
  return (
    <details open={open} className="group border-b border-gold-200/70 py-4 last:border-0">
      <summary className="flex cursor-pointer list-none items-center justify-between font-display text-[17px] font-semibold text-maroon-700 [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2">
          <span aria-hidden="true">{icon}</span> {title}
        </span>
        <span className="text-maroon-900/40 transition group-open:rotate-180" aria-hidden="true">
          ▾
        </span>
      </summary>
      <div className="mt-3 space-y-3">{children}</div>
    </details>
  );
}

export default function AdvancedSearch() {
  const { options: O } = useOptions();
  const [params, setParams] = useSearchParams();
  const paramsKey = params.toString();
  const applied = read(new URLSearchParams(paramsKey));
  const [f, setF] = useState(applied);
  useEffect(() => setF(read(new URLSearchParams(paramsKey))), [paramsKey]);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e?.target ? e.target.value : e }));
  const [showFilters, setShowFilters] = useState(false); // phones: filters fold away above the results

  const [state, setState] = useState({ items: null, total: 0, page: 1, hasMore: false, error: '', loadingMore: false });
  const fetchPage = useCallback(
    (page) => {
      const q = toQuery(read(new URLSearchParams(paramsKey)), page);
      setState((s) => (page === 1 ? { ...s, items: null, error: '' } : { ...s, loadingMore: true }));
      api
        .get('/discovery/search', { params: q })
        .then(({ data }) => setState((s) => ({ items: page === 1 ? data.items : [...(s.items || []), ...data.items], total: data.total, page, hasMore: data.hasMore, error: '', loadingMore: false })))
        .catch((err) => setState((s) => ({ ...s, items: page === 1 ? null : s.items, error: errorMessage(err), loadingMore: false })));
    },
    [paramsKey]
  );
  useEffect(() => fetchPage(1), [fetchPage]); // results show straight away, then follow every change

  const apply = (next) => {
    setParams(clean(next));
    setShowFilters(false);
  };
  const submit = (e) => {
    e.preventDefault();
    apply(f);
  };
  const reset = () => apply({});
  const removeFilter = (k) => apply({ ...applied, [k]: '' });
  const num = (k) => ({ value: f[k], onChange: set(k) });
  const looksLikeId = PROFILE_ID.test(f.text.trim());
  const activeChips = FILTER_KEYS.filter((k) => applied[k]);

  return (
    <div className="space-y-5">
      {/* ---------- search bar ---------- */}
      <form onSubmit={submit} className="card space-y-3 p-5 sm:p-6" role="search">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="font-display text-3xl font-bold text-maroon-600 sm:text-4xl">Advanced Search</h1>
            <p className="text-sm text-maroon-900/60">Search by name or Profile ID, and refine with the filters on the left.</p>
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <svg viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-maroon-900/40" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
            </svg>
            <input aria-label="Name or Profile ID" className="input py-3.5 pl-12 text-base" placeholder="Name or Profile ID — e.g. Priya  or  KN012" value={f.text} onChange={set('text')} maxLength={60} autoComplete="off" />
          </div>
          <Button type="submit" size="lg" className="sm:w-40">
            Search
          </Button>
          <Button variant="outline" size="lg" className="lg:hidden" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>
            ⚙ Filters{activeChips.length ? ` (${activeChips.length})` : ''}
          </Button>
        </div>
        {looksLikeId && <p className="text-xs text-maroon-900/60">Looking up Profile ID {f.text.trim().toUpperCase()} — must-have preferences are ignored for this.</p>}
      </form>

      <div className="grid items-start gap-5 lg:grid-cols-[300px_1fr]">
        {/* ---------- filters (left) ---------- */}
        <form onSubmit={submit} className={cx('card px-5 py-2 lg:sticky lg:top-24 lg:block lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto', showFilters ? 'block' : 'hidden')} aria-label="Filters">
          <Group title="Basic details" icon="👤">
            <div className="grid grid-cols-2 gap-2">
              <SelectInput label="Age from" options={ageOptions()} placeholder="Any" {...num('ageMin')} />
              <SelectInput label="to" options={ageOptions()} placeholder="Any" {...num('ageMax')} />
              <SelectInput label="Height from" options={heightOptions()} placeholder="Any" {...num('heightMin')} />
              <SelectInput label="to" options={heightOptions()} placeholder="Any" {...num('heightMax')} />
            </div>
            <SelectInput label="Marital status" options={toOptions(O.MARITAL_STATUSES)} placeholder="Any" value={f.maritalStatus} onChange={set('maritalStatus')} />
            <SelectInput label="Education" options={toOptions(O.EDUCATION_LEVELS)} placeholder="Any" value={f.education} onChange={set('education')} />
            <TextInput label="City" placeholder="e.g. Madurai" value={f.city} onChange={set('city')} maxLength={60} />
          </Group>

          <Group title="Religion & community" icon="🛕">
            <SelectInput label="Religion" options={toOptions(O.RELIGIONS)} placeholder="Any" value={f.religion} onChange={set('religion')} />
            <TextInput label="Community / caste" placeholder="e.g. Mudaliar" value={f.community} onChange={set('community')} maxLength={60} />
            <SelectInput label="Mother tongue" options={toOptions(O.MOTHER_TONGUES)} placeholder="Any" value={f.motherTongue} onChange={set('motherTongue')} />
          </Group>

          <Group title="Horoscope · ஜாதகம்" icon="🪔">
            <SelectInput label="Star (Nakshatram)" options={nakshatraOptions()} placeholder="Any" value={f.nakshatra} onChange={set('nakshatra')} />
            <SelectInput label="Rasi" options={rasiOptions()} placeholder="Any" value={f.rasi} onChange={set('rasi')} />
            <SelectInput label="Dosham" options={Object.entries(DOSHAM).map(([value, l]) => ({ value, label: l }))} placeholder="Any" value={f.dosham} onChange={set('dosham')} />
            <p className="text-xs text-maroon-900/55">Only profiles that share their horoscope with all members appear here.</p>
          </Group>

          <Group title="More options" icon="⚙">
            <Toggle label="With photo only" checked={f.withPhoto === 'true'} onChange={(v) => setF((s) => ({ ...s, withPhoto: v ? 'true' : '' }))} />
            <Toggle label="Apply my must-haves" checked={f.mustHaves === 'true'} onChange={(v) => setF((s) => ({ ...s, mustHaves: v ? 'true' : '' }))} />
          </Group>

          <div className="sticky bottom-0 -mx-5 flex gap-2 border-t border-gold-200/70 bg-white px-5 py-3">
            <Button variant="ghost" className="flex-1" onClick={reset}>
              Clear
            </Button>
            <Button type="submit" className="flex-[2]">
              Apply filters
            </Button>
          </div>
        </form>

        {/* ---------- results (right) ---------- */}
        <section className="min-w-0 space-y-4" aria-live="polite" aria-label="Results">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-lg font-semibold text-maroon-800">
              {state.items ? (
                <>
                  {state.total} profile{state.total === 1 ? '' : 's'}
                  {applied.text ? (
                    <>
                      {' '}
                      for “<span className="text-ink">{applied.text}</span>”
                    </>
                  ) : (
                    ' found'
                  )}
                </>
              ) : (
                'Searching…'
              )}
            </p>
            <label className="flex items-center gap-2 text-sm text-maroon-900/70">
              Sort
              <select className="input w-auto py-2" value={applied.sort || 'recent'} onChange={(e) => apply({ ...applied, sort: e.target.value === 'recent' ? '' : e.target.value })}>
                <option value="recent">Newest first</option>
                <option value="match">Best match</option>
                <option value="active">Recently active</option>
              </select>
            </label>
          </div>

          {activeChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {activeChips.map((k) => (
                <button key={k} type="button" onClick={() => removeFilter(k)} className="inline-flex items-center gap-1.5 rounded-full bg-maroon-50 px-3 py-1 text-sm font-medium text-maroon-700 ring-1 ring-maroon-200 hover:bg-maroon-100" aria-label={`Remove filter ${chipLabel(k, applied[k])}`}>
                  {chipLabel(k, applied[k])} <span aria-hidden="true">×</span>
                </button>
              ))}
              <button type="button" onClick={reset} className="text-sm font-medium text-maroon-700 hover:underline">
                Clear all
              </button>
            </div>
          )}

          {state.error && !state.items ? (
            <ErrorState message={state.error} onRetry={() => fetchPage(1)} />
          ) : !state.items ? (
            <div className="grid grid-cols-1 gap-5 min-[480px]:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <CardSkeleton key={i} />
              ))}
            </div>
          ) : state.items.length ? (
            <>
              <div className="grid grid-cols-1 gap-5 min-[480px]:grid-cols-2 xl:grid-cols-3">
                {state.items.map((p) => (
                  <ProfileCard key={p.profileCode} p={p} />
                ))}
              </div>
              {state.hasMore && (
                <div className="text-center">
                  <Button variant="outline" loading={state.loadingMore} onClick={() => fetchPage(state.page + 1)}>
                    Show more
                  </Button>
                </div>
              )}
            </>
          ) : (
            <EmptyState
              title="No profiles match"
              body={applied.mustHaves === 'true' ? 'Try fewer filters, or switch off “Apply my must-haves”.' : 'Try fewer filters, a shorter name, or check the Profile ID.'}
              action={
                <button type="button" onClick={reset} className="font-medium text-maroon-700 hover:underline">
                  Clear all filters
                </button>
              }
            />
          )}
        </section>
      </div>
    </div>
  );
}
