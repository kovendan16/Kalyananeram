import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import api, { errorMessage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { PhotoFrame } from '../components/ProfileCard';
import { Flower, Lotus } from '../components/Ornaments';
import { Alert, ErrorState } from '../components/ui';
import { VerificationStageBadge, shownStage } from '../components/VerificationStage';
import { VerificationRequest } from '../components/VerificationRequest';
import { CRITERIA_LABEL } from '../lib/format';

const cardShell = 'rounded-2xl bg-gradient-to-br from-[#fbf0dd] to-[#fdf8f0] p-6 shadow-[0_6px_22px_-14px_rgba(43,18,22,.35)] ring-1 ring-gold-200/70';

/* ------------------------------------------------------------ status cards */

function Ring({ value }) {
  const r = 40;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 100 100" className="size-24 shrink-0 -rotate-90" role="img" aria-label={`Profile ${value}% complete`}>
      <circle cx="50" cy="50" r={r} fill="none" stroke="#F4E8C8" strokeWidth="9" />
      <circle cx="50" cy="50" r={r} fill="none" stroke="url(#ring)" strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} className="transition-[stroke-dashoffset] duration-1000" />
      <defs>
        <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7B1E2E" />
          <stop offset="1" stopColor="#C8A04B" />
        </linearGradient>
      </defs>
      <text x="50" y="50" transform="rotate(90 50 50)" textAnchor="middle" dominantBaseline="central" className="fill-maroon-700 font-display text-[22px] font-bold">
        {value}%
      </text>
    </svg>
  );
}

const Check = ({ on }) => (
  <span className={`grid size-[20px] shrink-0 place-items-center rounded-full ${on ? 'bg-gold-400 text-white' : 'ring-1 ring-maroon-900/20'}`}>
    {on && (
      <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth="3.6" aria-hidden="true">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    )}
  </span>
);

/* ------------------------------------------------------------ banner (dashboard variation: photo left, words right) */

function PhotoBanner({ firstName }) {
  return (
    <section className="relative overflow-hidden rounded-3xl bg-maroon-800 shadow-[0_24px_60px_-30px_rgba(90,20,32,.6)] ring-1 ring-gold-200/40">
      <img
        src="/dashboard-hero.jpg"
        alt="A smiling couple in traditional dress in front of a temple"
        className="h-56 w-full object-cover object-[18%_30%] sm:h-72 lg:absolute lg:inset-0 lg:h-full"
      />
      {/* maroon veil on the right where the words sit */}
      <div className="pointer-events-none absolute inset-0 hidden bg-gradient-to-r from-transparent from-35% via-maroon-900/55 via-55% to-maroon-900/85 lg:block" />
      <div className="kolam-bg pointer-events-none absolute inset-y-0 right-0 hidden w-1/2 opacity-25 lg:block" />
      <Flower className="pointer-events-none absolute -right-14 -bottom-16 hidden size-56 text-gold-300/30 lg:block" />

      <div className="relative bg-gradient-to-b from-maroon-800 to-maroon-900 px-6 pt-8 pb-16 text-center sm:px-10 lg:ml-auto lg:w-[50%] lg:bg-none lg:py-14 lg:pr-14 lg:pb-20 lg:text-left">
        <p className="font-tamil text-gold-300">
          வணக்கம், <span className="font-sans font-medium text-gold-200">{firstName}</span>
        </p>
        <h1 className="mt-3 font-display text-[2rem] leading-tight font-semibold text-cream italic sm:text-[2.4rem] xl:text-[2.7rem]">“Matching Hearts With Trust And Tradition.”</h1>
        <p className="mt-3 font-tamil text-lg leading-relaxed text-gold-200 sm:text-xl">“நம்பிக்கையும் பாரம்பரியமும் இணைக்கும் இதயங்கள்.”</p>
        <Lotus light className="mt-5 lg:justify-start" />
        <div className="mt-6 flex flex-wrap justify-center gap-3 lg:justify-start">
          <Link to="/discover" className="rounded-xl bg-gradient-to-b from-gold-300 to-gold-400 px-6 py-3 font-semibold text-maroon-900 shadow-lg shadow-black/25 transition hover:brightness-105">
            Discover Matches
          </Link>
          <Link to="/profile/setup" className="rounded-xl border border-cream/50 px-6 py-3 font-medium text-cream transition hover:bg-white/10">
            Edit My Profile
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ personal stats strip */

function StatCell({ to, children, label }) {
  const body = (
    <>
      {children}
      <span className="mt-1 block text-[14px] leading-snug text-ink/60">{label}</span>
    </>
  );
  const cls = 'flex flex-col items-center justify-center px-5 py-5 text-center transition';
  return to ? (
    <Link to={to} className={`${cls} hover:bg-gold-50/70`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Explains when the member's own ★ must-haves are hiding profiles, with one-click fixes. */
function MustHaveNotice({ stats }) {
  if (!stats?.hiddenByMustHaves) return null;
  const n = stats.hiddenByMustHaves;
  const list = (stats.mustHaves || []).filter((c) => c !== 'age').map((c) => CRITERIA_LABEL[c]).join(', ');
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-gold-50 px-5 py-4 ring-1 ring-gold-200 sm:flex-row sm:items-center sm:justify-between" role="status">
      <p className="text-[15px] text-ink/85">
        <strong className="text-maroon-700">★ Your must-haves are hiding {n} profile{n === 1 ? '' : 's'}.</strong>{' '}
        {list ? `Profiles that don't match your must-have ${list} are not shown.` : "Profiles that don't match your must-haves are not shown."}
      </p>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Link to="/discover?mustHaves=false" className="rounded-xl bg-maroon-600 px-4 py-2 text-sm font-semibold text-white hover:bg-maroon-700">
          Show them anyway
        </Link>
        <Link to="/preferences" className="rounded-xl px-4 py-2 text-sm font-medium text-maroon-700 ring-1 ring-maroon-600/40 hover:bg-white">
          Edit must-haves
        </Link>
      </div>
    </div>
  );
}

function StatsStrip({ profile, user, stats: s }) {
  const num = (v) => (s ? (v ?? '—') : '…');
  const big = 'font-display text-[2.1rem] leading-none font-bold text-maroon-600 tabular-nums';
  return (
    <section
      aria-label="Your numbers"
      className="relative z-10 mx-auto grid max-w-[1150px] grid-cols-2 divide-maroon-900/10 rounded-2xl bg-white shadow-[0_24px_50px_-24px_rgba(90,20,32,.45)] ring-1 ring-gold-200/60 max-lg:[&>*:nth-child(-n+2)]:border-b max-lg:[&>*:nth-child(-n+2)]:border-maroon-900/10 max-lg:[&>*:nth-child(odd)]:border-r max-lg:[&>*:nth-child(odd)]:border-maroon-900/10 lg:grid-cols-4 lg:divide-x"
    >
      <StatCell to="/profile/setup" label="Profile strength">
        <span className={big}>{profile?.completeness ?? 0}%</span>
      </StatCell>
      <StatCell to="/discover?sort=recent" label="New matches this week">
        <span className={big}>{num(s?.newMatchesThisWeek)}</span>
      </StatCell>
      <StatCell label="Profile views this week">
        <span className={big}>{num(s?.viewsThisWeek)}</span>
      </StatCell>
      <StatCell label="Verified contact details">
        <span className="flex items-center gap-2 text-[15px] font-medium text-ink">
          <Check on={user?.emailVerified} /> Email
          <Check on={user?.mobileVerified} /> Mobile
        </span>
      </StatCell>
    </section>
  );
}

function StrengthCard({ profile }) {
  const done = profile?.completedSteps || [];
  const steps = [
    ['personal', 'About you'],
    ['family', 'Family details'],
    ['preferences', 'Partner preferences'],
    ['photos', 'Photos'],
  ];
  return (
    <div className={cardShell}>
      <h2 className="font-display text-[22px] font-bold text-maroon-600">Profile Strength</h2>
      <div className="mt-4 flex items-center gap-5">
        <Ring value={profile?.completeness ?? 0} />
        <ul className="space-y-2">
          {steps.map(([k, l]) => (
            <li key={k} className="flex items-center gap-2.5 text-[15px] text-ink/85">
              <Check on={done.includes(k)} />
              {done.includes(k) ? (
                l
              ) : (
                <Link to={`/profile/setup?step=${k}`} className="font-medium text-maroon-700 underline-offset-2 hover:underline">
                  Add {l.toLowerCase()}
                </Link>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function VerificationCard({ user, profile }) {
  const stage = profile?.verification?.stage;
  const checks = profile?.verification?.checks || {};
  const rows = [
    ['Mobile number', user?.mobileVerified, null],
    ...(user?.email ? [['Email address (optional)', user?.emailVerified, null]] : []),
    ['📞 Contact number checked by our team', checks.contact, null],
    ['🖼 Photos checked', checks.photo, null],
    ['📋 Profile details checked', checks.details, null],
    ['💍 Marriage consent confirmed', checks.consent, null],
  ];
  return (
    <div className={cardShell}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-[22px] font-bold text-maroon-600">Verification</h2>
        <VerificationStageBadge stage={shownStage(stage)} compact />
      </div>
      <p className="mt-1 text-sm text-ink/60">🟡 In progress → 🔵 details verified → 🟢 marriage consent verified. Our team verifies by phone.</p>
      <ul className="mt-4 space-y-2.5">
        {rows.map(([l, ok, note]) => (
          <li key={l} className="flex items-center justify-between gap-3 text-[15px]">
            <span className="flex items-center gap-2.5 text-ink/85">
              <Check on={ok} />
              {l}
            </span>
            {note ? (
              <span className="rounded bg-white/70 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-gold-700 uppercase">{note}</span>
            ) : ok ? (
              <span className="text-sm font-medium text-emerald-700">Verified</span>
            ) : l === 'Mobile number' || l.startsWith('Email') ? (
              <Link to="/settings#verify" className="text-sm font-semibold text-maroon-700 hover:underline">
                Verify now
              </Link>
            ) : (
              <span className="text-sm text-ink/45">Not verified yet</span>
            )}
          </li>
        ))}
      </ul>
      {profile?.isPublished && <VerificationRequest stage={stage} />}
    </div>
  );
}

function PreferencesCard({ prefs }) {
  return (
    <div className={`${cardShell} flex flex-col`}>
      <h2 className="font-display text-[22px] font-bold text-maroon-600">Looking For</h2>
      {prefs ? (
        <dl className="mt-4 space-y-2 text-[15px]">
          <div className="flex justify-between gap-3">
            <dt className="text-ink/60">Age</dt>
            <dd className="font-medium text-ink">
              {prefs.ageMin} – {prefs.ageMax} yrs
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink/60">Religion</dt>
            <dd className="text-right font-medium text-ink">{prefs.religions?.length ? prefs.religions.join(', ') : 'Open to all'}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink/60">★ Must-haves</dt>
            <dd className="text-right font-medium text-ink">{prefs.mandatory?.length ? prefs.mandatory.map((c) => CRITERIA_LABEL[c]).join(', ') : 'None'}</dd>
          </div>
        </dl>
      ) : (
        <p className="mt-4 text-sm text-ink/60">Loading…</p>
      )}
      <Link to="/preferences" className="mt-auto inline-flex w-fit items-center gap-2 pt-5 font-medium text-maroon-700 hover:underline">
        Edit preferences
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </Link>
    </div>
  );
}

/* ------------------------------------------------------------ profile rows */

function MatchTile({ p }) {
  const verified = p.badges?.identity ? 'ID verified' : p.badges?.mobile && p.badges?.email ? 'Verified' : null;
  return (
    <article className="group flex animate-fade-up flex-col overflow-hidden rounded-xl bg-white shadow-[0_6px_22px_-12px_rgba(43,18,22,.35)] ring-1 ring-maroon-900/5 transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_36px_-18px_rgba(123,30,46,.45)]">
      <Link to={`/profiles/${p.profileCode}`} className="relative block aspect-[4/3] overflow-hidden" tabIndex={-1} aria-hidden="true">
        <PhotoFrame photo={p.photo} name={p.displayName} gender={p.gender} className="object-[50%_40%] transition duration-700 group-hover:scale-[1.04]" />
        {p.matchPercent != null && (
          <span className="absolute top-3 left-3 rounded-full bg-white/95 px-2.5 py-[3px] text-[13px] font-semibold text-maroon-700 shadow">{p.matchPercent}% match</span>
        )}
        {verified && (
          <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-[#2e9e5b] px-2.5 py-[3px] text-[13px] font-medium text-white shadow">
            <svg viewBox="0 0 24 24" className="size-3.5 fill-current" aria-hidden="true">
              <path d="M12 2a10 10 0 100 20 10 10 0 000-20zm-1.5 14.5L6 12l1.4-1.4 3.1 3.1 6.1-6.1L18 9l-7.5 7.5z" />
            </svg>
            {verified}
          </span>
        )}
      </Link>
      <div className="flex flex-1 flex-col px-4 pt-3 pb-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 truncate font-sans text-[19px] font-semibold text-ink">
            {p.displayName}, {p.age}
          </h3>
          <VerificationStageBadge stage={shownStage(p.verificationStage)} compact className="mt-1 shrink-0" />
        </div>
        <p className="mt-0.5 line-clamp-1 text-[15px] text-ink/70">{[p.educationDetail, p.occupation].filter(Boolean).join(', ')}</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-[15px] text-ink/65">
          <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M12 21s-7-7.5-7-12a7 7 0 0114 0c0 4.5-7 12-7 12z" />
            <circle cx="12" cy="9" r="2.5" />
          </svg>
          {p.city}
          {p.activity && <span className="ml-auto text-xs text-ink/45">{p.activity}</span>}
        </p>
        <div className="mt-auto pt-3">
          <Link
            to={`/profiles/${p.profileCode}`}
            className="flex items-center justify-center rounded-lg bg-maroon-600 px-3 py-2 text-[15px] font-medium text-white transition hover:bg-maroon-700"
          >
            View Profile
          </Link>
        </div>
      </div>
    </article>
  );
}

function TileSkeleton() {
  return <div className="h-[22rem] animate-pulse rounded-xl bg-white/70 ring-1 ring-maroon-900/5" aria-hidden="true" />;
}

function useList(url) {
  const [state, setState] = useState({ loading: true, items: [], error: '' });
  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    api
      .get(url)
      .then((r) => setState({ loading: false, items: r.data.items, error: '' }))
      .catch((err) => setState({ loading: false, items: [], error: errorMessage(err) }));
  }, [url]);
  useEffect(load, [load]);
  return { ...state, reload: load };
}

function Row({ title, subtitle, url, link, emptyText }) {
  const { loading, items, error, reload } = useList(url);
  return (
    <section className="space-y-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="relative pb-2.5 font-display text-[2rem] font-semibold text-maroon-600">
            {title}
            <span className="absolute bottom-0 left-0 h-[3px] w-[52px] rounded-full bg-maroon-600" />
          </h2>
          {subtitle && <p className="mt-2 text-[15px] text-ink/55">{subtitle}</p>}
        </div>
        <Link to={link} className="mb-1 flex shrink-0 items-center gap-1.5 text-[16px] font-medium text-maroon-700 hover:underline">
          View All
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </Link>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <TileSkeleton key={i} />
          ))}
        </div>
      ) : items.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.slice(0, 4).map((p) => (
            <MatchTile key={p.profileCode} p={p} />
          ))}
        </div>
      ) : (
        <div className={`${cardShell} text-center`}>
          <p className="text-ink/70">{emptyText}</p>
          <Link to="/preferences" className="mt-2 inline-block font-medium text-maroon-700 hover:underline">
            Adjust your preferences
          </Link>
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------ page */

export default function Dashboard() {
  const { user, profile } = useAuth();
  const { state } = useLocation();
  const [prefs, setPrefs] = useState(null);
  const [stats, setStats] = useState(null);
  useEffect(() => {
    api
      .get('/discovery/stats')
      .then((r) => setStats(r.data))
      .catch(() => setStats({}));
  }, []);
  useEffect(() => {
    api
      .get('/profile/me')
      .then((r) => setPrefs(r.data.preferences || {}))
      .catch(() => setPrefs({}));
  }, []);

  return (
    <div className="space-y-12">
      {state?.flash && <Alert tone="success">{state.flash}</Alert>}

      <div>
        <PhotoBanner firstName={user?.fullName?.split(' ')[0]} />
        <div className="relative -mt-10 px-3 sm:px-8">
          <StatsStrip profile={profile} user={user} stats={stats} />
        </div>
      </div>

      <MustHaveNotice stats={stats} />

      <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-3" aria-label="Your profile">
        <StrengthCard profile={profile} />
        <PreferencesCard prefs={prefs} />
        <VerificationCard user={user} profile={profile} />
      </section>

      <Row
        title="Recommended for You"
        subtitle="Ranked by how well you fit each other’s preferences"
        url="/discovery/recommended?limit=8"
        link="/discover?sort=match"
        emptyText="No one matches your preferred age range and must-haves yet."
      />
      <Row title="Recently Joined" url="/discovery/recently-joined" link="/discover?tab=new" emptyText="No new members yet." />
      <Row title="Recently Active" url="/discovery/recently-active" link="/discover?sort=active" emptyText="No recently active members." />

      <Lotus className="pt-2" />
    </div>
  );
}
