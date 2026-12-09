import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api, { errorMessage } from '../lib/api';
import { useOptions } from '../context/OptionsContext';
import { PhotoFrame } from '../components/ProfileCard';
import { VerificationStageBadge, shownStage } from '../components/VerificationStage';
import { Button, ChipSelect, EmptyState, ErrorState, PageLoader, Toggle, cx } from '../components/ui';
import { countsChanged } from '../lib/notifications';
import { ageOptions, heightLabel, heightOptions, label, minIncomeOptions, toOptions } from '../lib/format';
import { NAKSHATRA, RASI, nakshatraOptions, rasiOptions } from '../lib/horoscope';

const LIST_KEYS = ['religion', 'motherTongue', 'maritalStatus', 'physicalStatus', 'education', 'occupation', 'diet', 'community', 'city', 'nakshatra', 'rasi'];
const NUM_KEYS = ['ageMin', 'ageMax', 'heightMin', 'heightMax'];
const BOOL_KEYS = ['verifiedOnly', 'withPhoto', 'withHoroscope', 'mustHaves'];
const LIMIT = 9;
const TABS = [
  ['all', 'All Matches'],
  ['new', 'Newly Joined'],
  ['near', 'Near Me'],
];

/** URL search params are the source of truth, so results are shareable and survive back/forward. */
function readFilters(params) {
  const f = { sort: params.get('sort') || 'match', tab: params.get('tab') || 'all', minIncome: params.get('minIncome') || '', page: Number(params.get('page')) || 1 };
  for (const k of BOOL_KEYS) f[k] = params.get(k) === 'true';
  for (const k of NUM_KEYS) f[k] = params.get(k) ? Number(params.get(k)) : '';
  for (const k of LIST_KEYS) f[k] = params.get(k) ? params.get(k).split(',') : [];
  return f;
}
function toParams(f, { withPage = false } = {}) {
  const p = {};
  if (f.sort && f.sort !== 'match') p.sort = f.sort;
  if (f.tab && f.tab !== 'all') p.tab = f.tab;
  if (f.minIncome) p.minIncome = f.minIncome;
  for (const k of BOOL_KEYS) if (f[k]) p[k] = 'true';
  for (const k of NUM_KEYS) if (f[k] !== '' && f[k] != null) p[k] = String(f[k]);
  for (const k of LIST_KEYS) if (f[k]?.length) p[k] = f[k].join(',');
  if (withPage && f.page > 1) p.page = String(f.page);
  return p;
}
const heightShort = (cm) => (cm ? heightLabel(cm).split(' · ')[0] : '');

/* ------------------------------------------------------------------ filters */

function SideSelect({ label: l, value, onChange, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-ink">{l}</span>
      <select className="input py-2 text-[15px]" value={value} onChange={onChange}>
        {children}
      </select>
    </label>
  );
}

function Check({ checked, onChange, children }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 py-1 text-[15px] text-ink/85">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 rounded accent-maroon-600" />
      {children}
    </label>
  );
}

function Filters({ value, onApply, onClear }) {
  const { options: O } = useOptions();
  const [f, setF] = useState(value);
  const [more, setMore] = useState(false);
  useEffect(() => setF(value), [value]);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const num = (k) => ({ value: f[k], onChange: (e) => set(k)(e.target.value ? Number(e.target.value) : '') });
  const toggleIn = (k, v) => (on) => set(k)(on ? [...f[k], v] : f[k].filter((x) => x !== v));
  const star = f.nakshatra[0] ? `n:${f.nakshatra[0]}` : f.rasi[0] ? `r:${f.rasi[0]}` : '';

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        onApply(f);
      }}
    >
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl font-bold text-maroon-700">Filters</h2>
        <button type="button" onClick={onClear} className="text-sm font-semibold text-maroon-600 hover:underline">
          Clear all
        </button>
      </div>

      <div>
        <span className="mb-1.5 block text-sm font-semibold text-ink">Age</span>
        <div className="grid grid-cols-2 gap-2">
          <select className="input py-2 text-[15px]" aria-label="Age from" {...num('ageMin')}>
            <option value="">Any</option>
            {ageOptions().map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <select className="input py-2 text-[15px]" aria-label="Age to" {...num('ageMax')}>
            <option value="">Any</option>
            {ageOptions().map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      </div>

      <div>
        <span className="mb-1.5 block text-sm font-semibold text-ink">Height</span>
        <div className="grid grid-cols-2 gap-2">
          <select className="input py-2 text-[15px]" aria-label="Height from" {...num('heightMin')}>
            <option value="">Any</option>
            {heightOptions().map((o) => <option key={o.value} value={o.value}>{heightShort(o.value)}</option>)}
          </select>
          <select className="input py-2 text-[15px]" aria-label="Height to" {...num('heightMax')}>
            <option value="">Any</option>
            {heightOptions().map((o) => <option key={o.value} value={o.value}>{heightShort(o.value)}</option>)}
          </select>
        </div>
      </div>

      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold text-ink">Location</span>
        <input className="input py-2 text-[15px]" placeholder="Any location (city)" value={f.city.join(', ')} onChange={(e) => set('city')(e.target.value.split(',').map((s) => s.trim()).filter(Boolean))} />
      </label>

      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold text-ink">Community</span>
        <input className="input py-2 text-[15px]" placeholder="Any community" value={f.community.join(', ')} onChange={(e) => set('community')(e.target.value.split(',').map((s) => s.trim()).filter(Boolean))} />
      </label>

      <SideSelect
        label="Star / Rasi"
        value={star}
        onChange={(e) => {
          const [kind, key] = e.target.value.split(':');
          setF((s) => ({ ...s, nakshatra: kind === 'n' ? [key] : [], rasi: kind === 'r' ? [key] : [] }));
        }}
      >
        <option value="">Any star</option>
        <optgroup label="Star (Nakshatra)">
          {nakshatraOptions().map((o) => <option key={o.value} value={`n:${o.value}`}>{o.label}</option>)}
        </optgroup>
        <optgroup label="Rasi">
          {rasiOptions().map((o) => <option key={o.value} value={`r:${o.value}`}>{o.label}</option>)}
        </optgroup>
      </SideSelect>

      <fieldset>
        <legend className="mb-1 text-sm font-semibold text-ink">Education</legend>
        {O.EDUCATION_LEVELS.map((v) => (
          <Check key={v} checked={f.education.includes(v)} onChange={toggleIn('education', v)}>
            {label(v)}
          </Check>
        ))}
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-sm font-semibold text-ink">Show only</legend>
        <Check checked={f.verifiedOnly} onChange={set('verifiedOnly')}>Verified profiles</Check>
        <Check checked={f.withPhoto} onChange={set('withPhoto')}>With photo</Check>
        <Check checked={f.withHoroscope} onChange={set('withHoroscope')}>Horoscope available</Check>
      </fieldset>

      <div className="border-t border-gold-200/70 pt-3">
        <button type="button" onClick={() => setMore((m) => !m)} className="flex w-full items-center justify-between text-sm font-semibold text-maroon-700" aria-expanded={more}>
          More filters <span aria-hidden="true">{more ? '−' : '+'}</span>
        </button>
        {more && (
          <div className="mt-4 space-y-5">
            <Toggle label="Apply my must-haves" description="Hide profiles that miss a ★ must-have in your partner preferences" checked={f.mustHaves} onChange={set('mustHaves')} />
            <ChipSelect label="Religion" options={toOptions(O.RELIGIONS)} value={f.religion} onChange={set('religion')} hint="" />
            <ChipSelect label="Mother tongue" options={toOptions(O.MOTHER_TONGUES)} value={f.motherTongue} onChange={set('motherTongue')} hint="" />
            <ChipSelect label="Marital status" options={toOptions(O.MARITAL_STATUSES)} value={f.maritalStatus} onChange={set('maritalStatus')} hint="" />
            <ChipSelect label="Profession" options={toOptions(O.OCCUPATION_SECTORS)} value={f.occupation} onChange={set('occupation')} hint="" />
            <ChipSelect label="Diet" options={toOptions(O.DIET)} value={f.diet} onChange={set('diet')} hint="" />
            <ChipSelect label="Physical status" options={toOptions(O.PHYSICAL_STATUSES)} value={f.physicalStatus} onChange={set('physicalStatus')} hint="" />
            <SideSelect label="Monthly income" value={f.minIncome} onChange={(e) => set('minIncome')(e.target.value)}>
              <option value="">Any income</option>
              {minIncomeOptions().map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </SideSelect>
          </div>
        )}
      </div>

      <div className="sticky bottom-0 bg-white pt-2 pb-1">
        <Button type="submit" className="w-full">
          Apply filters
        </Button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ active chips */

function activeChips(f) {
  const chips = [];
  if (f.ageMin || f.ageMax) chips.push(['age', `${f.ageMin || 18} – ${f.ageMax || 70} yrs`, { ageMin: '', ageMax: '' }]);
  if (f.heightMin || f.heightMax) chips.push(['height', `${heightShort(f.heightMin) || 'Any'} – ${heightShort(f.heightMax) || 'Any'}`, { heightMin: '', heightMax: '' }]);
  for (const k of ['education', 'religion', 'motherTongue', 'maritalStatus', 'occupation', 'diet', 'physicalStatus']) for (const v of f[k]) chips.push([`${k}:${v}`, label(v), { [k]: f[k].filter((x) => x !== v) }]);
  for (const v of f.city) chips.push([`city:${v}`, v, { city: f.city.filter((x) => x !== v) }]);
  for (const v of f.community) chips.push([`community:${v}`, v, { community: f.community.filter((x) => x !== v) }]);
  if (f.nakshatra[0]) chips.push(['star', `Star: ${NAKSHATRA[f.nakshatra[0]]?.[1] || f.nakshatra[0]}`, { nakshatra: [] }]);
  if (f.rasi[0]) chips.push(['rasi', `Rasi: ${RASI[f.rasi[0]]?.en || f.rasi[0]}`, { rasi: [] }]);
  if (f.minIncome) chips.push(['income', `Income: ${label(f.minIncome)}+`, { minIncome: '' }]);
  if (f.verifiedOnly) chips.push(['verified', 'Verified', { verifiedOnly: false }]);
  if (f.withPhoto) chips.push(['photo', 'With photo', { withPhoto: false }]);
  if (f.withHoroscope) chips.push(['horoscope', 'Horoscope', { withHoroscope: false }]);
  if (f.mustHaves) chips.push(['must', 'My must-haves', { mustHaves: false }]);
  return chips;
}

/* ------------------------------------------------------------------ card */

const HeartIcon = ({ filled }) => (
  <svg viewBox="0 0 24 24" className="size-[18px]" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M12 21s-7.5-4.6-9.3-9.2C1.4 8.4 3.6 5 7 5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3.4 0 5.6 3.4 4.3 6.8C19.5 16.4 12 21 12 21z" strokeLinejoin="round" />
  </svg>
);
const PhoneIcon = () => (
  <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2" strokeLinejoin="round" />
  </svg>
);

function MatchCard({ p }) {
  const [saved, setSaved] = useState(Boolean(p.viewer?.saved));
  const [interest, setInterest] = useState(p.viewer?.interest || 'none');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const to = `/profiles/${p.profileCode}`;
  const run = async (kind, fn) => {
    setBusy(kind);
    setError('');
    try {
      await fn();
      countsChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy('');
    }
  };
  const toggleSave = () =>
    run('save', async () => {
      await (saved ? api.delete(`/shortlist/${p.profileCode}`) : api.put(`/shortlist/${p.profileCode}`));
      setSaved(!saved);
    });
  const sendInterest = () =>
    run('interest', async () => {
      const { data } = await api.post(`/interests/to/${p.profileCode}`, {});
      setInterest(data.state || 'sent');
    });
  const connected = interest === 'connected';
  const line1 = [heightShort(p.heightCm), p.motherTongue, p.religion].filter(Boolean).join(' · ');
  const line2 = [p.occupation, p.city].filter(Boolean).join(' · ');

  return (
    <article className="group flex animate-fade-up flex-col overflow-hidden rounded-2xl bg-white shadow-[0_6px_22px_-14px_rgba(43,18,22,.35)] ring-1 ring-maroon-900/5 transition hover:-translate-y-0.5 hover:shadow-[0_18px_34px_-18px_rgba(123,30,46,.45)]">
      <Link to={to} className="relative block aspect-[5/4] overflow-hidden bg-[#efe1d6]" tabIndex={-1} aria-hidden="true">
        <PhotoFrame photo={p.photo} name={p.displayName} gender={p.gender} className="object-[50%_30%] transition duration-700 group-hover:scale-[1.03]" />
        <VerificationStageBadge stage={shownStage(p.verificationStage)} variant="solid" compact className="absolute top-2.5 right-2.5" />
        {p.matchPercent != null && <span className="absolute bottom-2.5 left-2.5 rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-semibold text-maroon-700 shadow">{p.matchPercent}% match</span>}
      </Link>
      <div className="flex flex-1 flex-col px-4 pt-3 pb-4">
        <Link to={to} className="font-sans text-[17px] font-bold text-ink hover:text-maroon-700">
          {p.displayName}, {p.age}
        </Link>
        {line1 && <p className="mt-0.5 line-clamp-1 text-sm text-ink/60">{line1}</p>}
        {line2 && <p className="line-clamp-1 text-sm text-ink/60">{line2}</p>}
        <div className="mt-auto flex items-center gap-2 pt-3">
          {interest === 'none' || interest === 'declined' ? (
            <Button size="sm" className="flex-1" loading={busy === 'interest'} onClick={sendInterest} disabled={interest === 'declined'}>
              {interest === 'declined' ? 'Declined' : 'Send Interest'}
            </Button>
          ) : interest === 'sent' ? (
            <span className="flex-1 rounded-lg bg-gold-100 px-3 py-2 text-center text-sm font-semibold text-maroon-800">✓ Interest sent</span>
          ) : interest === 'received' ? (
            <Link to={to} className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 text-center text-sm font-semibold text-white hover:bg-emerald-700">
              Respond
            </Link>
          ) : (
            <Link to={to} className="flex-1 rounded-lg bg-emerald-50 px-3 py-2 text-center text-sm font-semibold text-emerald-800 ring-1 ring-emerald-200">
              ✓ Connected
            </Link>
          )}
          <button
            type="button"
            onClick={toggleSave}
            disabled={busy === 'save'}
            aria-pressed={saved}
            aria-label={saved ? 'Remove from saved' : 'Shortlist'}
            title={saved ? 'Saved — click to remove' : 'Shortlist'}
            className={cx('grid size-9 shrink-0 place-items-center rounded-lg ring-1 transition', saved ? 'bg-maroon-600 text-white ring-maroon-600' : 'text-maroon-600 ring-maroon-600/30 hover:bg-maroon-50')}
          >
            <HeartIcon filled={saved} />
          </button>
          <Link
            to={to}
            aria-label={connected ? 'Call (open profile)' : 'Call — available after connecting'}
            title={connected ? 'Open profile to call' : 'Mobile number is shared after they accept your interest'}
            className={cx('grid size-9 shrink-0 place-items-center rounded-lg ring-1 transition', connected ? 'bg-emerald-600 text-white ring-emerald-600' : 'text-emerald-700 ring-emerald-600/30 hover:bg-emerald-50')}
          >
            <PhoneIcon />
          </Link>
        </div>
        {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
      </div>
    </article>
  );
}

function CardSkeletonTile() {
  return <div className="h-[22rem] animate-pulse rounded-2xl bg-white/70 ring-1 ring-maroon-900/5" aria-hidden="true" />;
}

/* ------------------------------------------------------------------ pagination */

function Pagination({ page, pages, onPage }) {
  if (pages <= 1) return null;
  const nums = [];
  for (let i = Math.max(1, page - 2); i <= Math.min(pages, page + 2); i += 1) nums.push(i);
  const btn = 'grid size-9 place-items-center rounded-full text-sm font-semibold ring-1 transition disabled:opacity-40';
  return (
    <nav className="mt-8 flex items-center justify-center gap-2" aria-label="Pages">
      <button className={cx(btn, 'text-maroon-700 ring-maroon-900/15 hover:bg-maroon-50')} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
        ‹
      </button>
      {nums[0] > 1 && <span className="px-1 text-ink/40">…</span>}
      {nums.map((n) => (
        <button key={n} onClick={() => onPage(n)} aria-current={n === page ? 'page' : undefined} className={cx(btn, n === page ? 'bg-maroon-600 text-white ring-maroon-600' : 'text-maroon-700 ring-maroon-900/15 hover:bg-maroon-50')}>
          {n}
        </button>
      ))}
      {nums[nums.length - 1] < pages && <span className="px-1 text-ink/40">…</span>}
      <button className={cx(btn, 'text-maroon-700 ring-maroon-900/15 hover:bg-maroon-50')} disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
        ›
      </button>
    </nav>
  );
}

/* ------------------------------------------------------------------ page */

export default function Discover() {
  const { options } = useOptions();
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => readFilters(params), [params]);
  const [state, setState] = useState({ items: [], total: 0, loading: true, error: '' });
  const [showFilters, setShowFilters] = useState(false);

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const q = { ...toParams(filters), sort: filters.tab === 'new' ? 'recent' : filters.sort, page: filters.page, limit: LIMIT };
      delete q.tab;
      if (filters.tab === 'near') q.nearMe = 'true';
      const { data } = await api.get('/discovery/search', { params: q });
      setState({ items: data.items, total: data.total, loading: false, error: '' });
    } catch (err) {
      setState((s) => ({ ...s, loading: false, error: errorMessage(err) }));
    }
  }, [filters]);
  useEffect(() => {
    load();
  }, [load]);

  if (!options) return <PageLoader />;
  const go = (next) => {
    setParams(toParams({ ...filters, ...next, page: next.page || 1 }, { withPage: true }));
    if (next.page) window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const apply = (f) => {
    setParams(toParams({ ...f, sort: filters.sort, tab: filters.tab }));
    setShowFilters(false);
  };
  const clear = () => {
    setParams(toParams({ sort: filters.sort, tab: filters.tab, ...Object.fromEntries([...LIST_KEYS.map((k) => [k, []]), ...NUM_KEYS.map((k) => [k, ''])]) }));
    setShowFilters(false);
  };
  const chips = activeChips(filters);
  const pages = Math.ceil(state.total / LIMIT);

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-4xl font-bold text-maroon-600 sm:text-5xl">Discover Matches</h1>
          <p className="mt-1 text-ink/60" aria-live="polite">
            {state.loading ? 'Searching…' : `${state.total} ${state.total === 1 ? 'profile matches' : 'profiles match'} your preferences`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Views">
          {TABS.map(([k, l]) => (
            <button
              key={k}
              role="tab"
              aria-selected={filters.tab === k}
              onClick={() => go({ tab: k })}
              className={cx('rounded-full px-4 py-2 text-sm font-semibold transition', filters.tab === k ? 'bg-maroon-600 text-white shadow-sm' : 'bg-white text-ink ring-1 ring-maroon-900/10 hover:text-maroon-700')}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <aside
          className={cx(
            'lg:sticky lg:top-24 lg:block lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:rounded-2xl lg:bg-white lg:p-5 lg:shadow-[0_6px_22px_-14px_rgba(43,18,22,.35)] lg:ring-1 lg:ring-maroon-900/5',
            showFilters ? 'fixed inset-0 z-50 overflow-y-auto bg-white p-5' : 'hidden'
          )}
          aria-label="Search filters"
        >
          <button className="mb-2 ml-auto block rounded-lg p-2 text-maroon-700 lg:hidden" onClick={() => setShowFilters(false)} aria-label="Close filters">
            ✕
          </button>
          <Filters value={filters} onApply={apply} onClear={clear} />
        </aside>

        <section aria-busy={state.loading}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" className="lg:hidden" onClick={() => setShowFilters(true)}>
                Filters {chips.length > 0 && <span className="ml-1 rounded-full bg-maroon-600 px-1.5 text-xs text-white">{chips.length}</span>}
              </Button>
              {chips.map(([k, l, patch]) => (
                <span key={k} className="inline-flex items-center gap-1 rounded-full bg-gold-50 py-1 pr-1.5 pl-3 text-sm font-medium text-maroon-800 ring-1 ring-gold-200">
                  {l}
                  <button type="button" onClick={() => go(patch)} aria-label={`Remove ${l}`} className="grid size-5 place-items-center rounded-full text-maroon-600 hover:bg-gold-200">
                    ×
                  </button>
                </span>
              ))}
            </div>
            {filters.tab !== 'new' && (
              <label className="flex items-center gap-2 text-sm text-ink/60">
                Sort by
                <select className="input w-auto py-1.5 text-sm" value={filters.sort} onChange={(e) => go({ sort: e.target.value })}>
                  <option value="match">Best match</option>
                  <option value="recent">Recently joined</option>
                  <option value="active">Recently active</option>
                </select>
              </label>
            )}
          </div>

          {state.error ? (
            <ErrorState message={state.error} onRetry={load} />
          ) : state.loading ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <CardSkeletonTile key={i} />
              ))}
            </div>
          ) : state.items.length === 0 ? (
            <EmptyState
              title={filters.tab === 'near' ? 'No matches in your city yet' : 'No profiles match these filters'}
              body={filters.mustHaves ? 'Your ★ must-have partner preferences are applied too — try switching them off under More filters.' : 'Try widening the age range or removing a few filters.'}
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {filters.tab !== 'all' && (
                    <Button variant="outline" onClick={() => go({ tab: 'all' })}>
                      Show all matches
                    </Button>
                  )}
                  {chips.length > 0 && (
                    <Button variant="outline" onClick={clear}>
                      Clear all filters
                    </Button>
                  )}
                </div>
              }
            />
          ) : (
            <>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {state.items.map((p) => (
                  <MatchCard key={p.profileCode} p={p} />
                ))}
              </div>
              <Pagination page={filters.page} pages={pages} onPage={(n) => go({ page: n })} />
            </>
          )}
        </section>
      </div>
    </div>
  );
}
