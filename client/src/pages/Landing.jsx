import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errorMessage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { LogoMark } from '../components/Logo';
import { cx } from '../components/ui';
import { Flower, LeafSprig, Lotus, Scroll, ZodiacWheel } from '../components/Ornaments';
import { HeroSearch } from '../components/QuickSearch';
import { defaultPhoto, avatarFallback } from '../components/ProfileCard';
import { InstallAppButton, InstallBanner } from '../components/InstallApp';
import { VerificationStageBadge, shownStage } from '../components/VerificationStage';

/* ============================================================ header */

function LanguagePicker() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  return (
    <div ref={ref} className="relative hidden sm:block">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="listbox" className="flex items-center gap-1.5 rounded-lg px-2 py-2 text-[15px] font-medium text-maroon-900 hover:bg-maroon-50">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
        </svg>
        EN
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <ul role="listbox" className="absolute right-0 z-30 mt-1 w-44 rounded-xl bg-white p-1 text-sm shadow-lg ring-1 ring-maroon-900/10">
          <li role="option" aria-selected="true" className="rounded-lg bg-maroon-50 px-3 py-2 font-medium text-maroon-800">
            English
          </li>
          <li role="option" aria-selected="false" aria-disabled="true" className="flex items-center justify-between rounded-lg px-3 py-2 text-maroon-900/45">
            <span className="font-tamil">தமிழ்</span>
            <span className="text-[11px]">Coming soon</span>
          </li>
        </ul>
      )}
    </div>
  );
}

function Header({ authed }) {
  const [menu, setMenu] = useState(false);
  const nav = [
    ['/', 'Home'],
    ['/discover', 'Search Profiles'],
    ['/horoscope', 'Horoscope'],
    ['/membership', 'Membership'],
    ['#about', 'About'],
  ];
  const item = (to, l, cls) =>
    to.startsWith('#') ? (
      <a key={l} href={to} className={cls} onClick={() => setMenu(false)}>
        {l}
      </a>
    ) : (
      <Link key={l} to={to} className={cls} onClick={() => setMenu(false)}>
        {l}
      </Link>
    );
  return (
    <>
    <InstallBanner />
    <header className="relative z-20 bg-[#fdf8f0]">
      <Flower className="pointer-events-none absolute -top-6 left-3 hidden size-16 text-gold-300 md:block" petals={8} />
      <div className="mx-auto flex h-[72px] max-w-[1480px] items-center justify-between gap-2 px-3 sm:h-[88px] sm:gap-4 sm:px-8 lg:px-12">
        <Link to="/" aria-label="Kalyana Neram home" className="flex min-w-0 items-center gap-2 sm:gap-3 lg:pl-10">
          <LogoMark className="size-10 sm:size-[68px]" />
          <span className="leading-none">
            <span className="block font-display text-[1.05rem] font-bold text-maroon-600 min-[350px]:text-[1.15rem] min-[380px]:text-xl sm:text-[2.15rem]">KalyanaNeram</span>
            <span className="mt-1 hidden font-serif text-[15px] font-semibold text-maroon-900/80 italic sm:block">Where Families Meet, Relationships Begin</span>
          </span>
        </Link>
        <nav className="hidden items-center gap-2 xl:flex" aria-label="Main">
          {nav.map(([to, l], i) =>
            item(to, l, i === 0 ? 'rounded-xl bg-maroon-600 px-5 py-2.5 text-[15px] font-medium text-white shadow-sm' : 'px-3 py-2.5 text-[15px] font-medium text-maroon-900 transition hover:text-maroon-600')
          )}
        </nav>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-4">
          <InstallAppButton className="hidden lg:inline-flex" />
          <LanguagePicker />
          {authed ? (
            <Link to="/dashboard" className="rounded-xl bg-maroon-600 px-3 py-2 text-sm font-semibold sm:px-5 sm:py-2.5 sm:text-[15px] text-white hover:bg-maroon-700">
              My Dashboard
            </Link>
          ) : (
            <>
              <Link to="/login" className="hidden rounded-xl border border-maroon-600/50 px-3 py-2 text-sm font-medium sm:inline-block sm:px-6 sm:py-2.5 sm:text-[15px] text-maroon-700 transition hover:bg-maroon-50">
                Login
              </Link>
              <Link to="/register" className="rounded-xl bg-maroon-600 px-3 py-2 text-sm font-semibold text-white shadow-sm sm:px-6 sm:py-2.5 sm:text-[15px] transition hover:bg-maroon-700">
                Register
              </Link>
            </>
          )}
          <button className="rounded-lg p-1.5 text-maroon-700 sm:p-2 xl:hidden" onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-label="Menu">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2">
              <path d={menu ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>
      {menu && (
        <nav className="border-t border-gold-200 bg-[#fdf8f0] px-4 py-2 xl:hidden" aria-label="Main mobile">
          {nav.map(([to, l]) => item(to, l, 'block rounded-lg px-3 py-2.5 font-medium text-maroon-900 hover:bg-maroon-50'))}
          {!authed && (
            <Link to="/login" className="mt-1 block rounded-lg border border-maroon-600/40 px-3 py-2.5 text-center font-semibold text-maroon-700 hover:bg-maroon-50 sm:hidden">
              Login
            </Link>
          )}
          <div className="mt-2 flex justify-center sm:hidden">
            <InstallAppButton />
          </div>
        </nav>
      )}
    </header>
    </>
  );
}

/* ============================================================ hero + search */

function HeroPhoto() {
  const [ok, setOk] = useState(true);
  if (!ok) return null;
  return (
    <img
      src="/hero.jpg"
      alt=""
      aria-hidden="true"
      onError={() => setOk(false)}
      className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[56%] object-cover object-[22%_22%] [mask-image:linear-gradient(to_right,transparent,rgba(0,0,0,.9)_20%,black_38%)] lg:block"
    />
  );
}

/* ============================================================ trust strip */

const TRUST = [
  { lines: ['100% Verified', 'Profiles'], icon: <path d="M12 2l8.5 3.6v6.2c0 5.1-3.6 9.5-8.5 10.7-4.9-1.2-8.5-5.6-8.5-10.7V5.6L12 2zm-1.3 14.1l6-6-1.6-1.6-4.4 4.4-2.1-2.1-1.6 1.6 3.7 3.7z" /> },
  { lines: ['Trusted by', 'Families'], icon: <path d="M7 3h10l4.5 6L12 21.5 2.5 9 7 3zm.9 2L5.4 8.4h3.5L10 5H7.9zm4.1 0l-1 3.4h2L12 5zm2 0l1.1 3.4h3.5L16.1 5H14zM5.6 10.4l5.2 7.1-2-7.1H5.6zm5.3 0l1.1 4.1 1.1-4.1h-2.2zm4.3 0l-2 7.1 5.2-7.1h-3.2z" /> },
  {
    lines: ['Horoscope', 'Matching'],
    soon: true,
    icon: (
      <g fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round">
        <path d="M5 20L19 4" />
        <circle cx="6.5" cy="7" r="3" />
        <circle cx="16.5" cy="17" r="3" />
        <path d="M3 4c2-1.5 5-1.5 7 0" />
      </g>
    ),
  },
  { lines: ['Dedicated', 'Support'], icon: <path d="M12 1a9 9 0 00-9 9v7a3 3 0 003 3h3v-8H5v-2a7 7 0 0114 0v2h-4v8h4v1h-6v2h6a2 2 0 002-2V10a9 9 0 00-9-9z" /> },
];

/* ============================================================ profiles + sidebar */

function ProfileTile({ p, authed }) {
  const profileUrl = `/p/${p.key}`; // resolved to the real profile ID after sign-in
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const toggleShortlist = async () => {
    setBusy(true);
    setNote('');
    try {
      const { data } = await api.get(`/showcase/${p.key}`);
      if (saved) await api.delete(`/shortlist/${data.code}`);
      else await api.put(`/shortlist/${data.code}`);
      setSaved(!saved);
    } catch (err) {
      setNote(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const btn = 'inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-2 font-medium transition disabled:opacity-60';
  const heart = (
    <svg viewBox="0 0 24 24" className="size-4" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 21l-1.5-1.3C5.4 15.1 2 12 2 8.2 2 5.1 4.4 3 7.3 3c1.7 0 3.4.8 4.7 2.1C13.3 3.8 15 3 16.7 3 19.6 3 22 5.1 22 8.2c0 3.8-3.4 6.9-8.5 11.5L12 21z" />
    </svg>
  );
  return (
    <article className="group flex animate-fade-up flex-col overflow-hidden rounded-xl bg-white shadow-[0_6px_22px_-12px_rgba(43,18,22,.35)] ring-1 ring-maroon-900/5 transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_36px_-18px_rgba(123,30,46,.45)]">
      <div className="relative aspect-[4/3] overflow-hidden bg-gradient-to-br from-maroon-50 to-gold-50">
        {p.photo?.url ? (
          <img src={p.photo.url} alt={`Photo of ${p.name}`} className="h-full w-full object-cover object-[50%_40%] transition duration-700 group-hover:scale-[1.04]" loading="lazy" />
        ) : (
          <img src={defaultPhoto(p.gender)} onError={avatarFallback(p.gender)} alt="" aria-hidden="true" className="h-full w-full object-cover object-[50%_12%]" />
        )}
        <VerificationStageBadge stage={shownStage(p.verificationStage)} variant="solid" compact className="absolute top-3 right-3" />
      </div>
      <div className="flex flex-1 flex-col px-4 pt-3 pb-4">
        <h3 className="font-sans text-[19px] font-semibold text-ink">
          {p.name}, {p.age}
        </h3>
        <p className="mt-0.5 line-clamp-1 text-[15px] text-maroon-900/70">{[p.education, p.occupation].filter(Boolean).join(', ')}</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-[15px] text-maroon-900/65">
          <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M12 21s-7-7.5-7-12a7 7 0 0114 0c0 4.5-7 12-7 12z" />
            <circle cx="12" cy="9" r="2.5" />
          </svg>
          {p.city}
        </p>
        <div className="mt-auto flex gap-2 pt-3 text-[15px] whitespace-nowrap">
          {authed ? (
            <button type="button" onClick={toggleShortlist} disabled={busy} aria-pressed={saved} className={cx(btn, saved ? 'bg-maroon-50 text-maroon-700 ring-1 ring-maroon-600/60' : 'border border-maroon-600/60 text-maroon-700 hover:bg-maroon-50')}>
              {heart}
              {saved ? 'Shortlisted' : 'Shortlist'}
            </button>
          ) : (
            <Link to="/login" state={{ from: profileUrl }} className={cx(btn, 'border border-maroon-600/60 text-maroon-700 hover:bg-maroon-50')}>
              {heart}
              Shortlist
            </Link>
          )}
          <Link to={authed ? profileUrl : '/login'} state={authed ? undefined : { from: profileUrl }} className={cx(btn, 'bg-maroon-600 text-white hover:bg-maroon-700')}>
            View Profile
          </Link>
        </div>
        {note && <p className="mt-2 text-xs text-red-700">{note}</p>}
      </div>
    </article>
  );
}

function HoroscopeCard() {
  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#fbf0dd] to-[#fdf8f0] p-6 shadow-[0_6px_22px_-14px_rgba(43,18,22,.35)] ring-1 ring-gold-200/70">
      <div className="flex items-start gap-4">
        <ZodiacWheel className="size-[76px] shrink-0 text-gold-400" />
        <div>
          <h3 className="font-display text-[21px] font-bold whitespace-nowrap text-maroon-600">Horoscope Match</h3>
          <p className="mt-1.5 text-[15px] leading-snug text-maroon-900/75">Check compatibility with our accurate Porutham matching</p>
        </div>
      </div>
      <div className="relative mt-5 flex min-h-12 items-end justify-between">
        <Link to="/horoscope" className="inline-flex items-center gap-2 rounded-xl bg-maroon-600 px-6 py-3 text-[16px] font-medium text-white shadow-sm hover:bg-maroon-700">
          Check Now
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </Link>
        <Scroll className="absolute -right-3 -bottom-7 h-20 rotate-12 opacity-90" />
      </div>
    </div>
  );
}

function WhyChooseUs() {
  return (
    <div id="about" className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#fcf3e4] to-[#fdf8f0] p-6 shadow-[0_6px_22px_-14px_rgba(43,18,22,.35)] ring-1 ring-gold-200/70">
      <Flower className="pointer-events-none absolute -right-6 -bottom-8 size-28 text-gold-200" petals={8} />
      <h3 className="relative font-display text-[26px] font-semibold text-ink">Why Choose Us?</h3>
      <ul className="relative mt-4 space-y-3">
        {['Verified Profiles', 'Secure & Private', 'Trusted by Families', 'Easy to Use'].map((x) => (
          <li key={x} className="flex items-center gap-3 text-[16px] text-ink/85">
            <span className="grid size-[22px] place-items-center rounded-full bg-gold-400 text-white">
              <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="3.4" aria-hidden="true">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </span>
            {x}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ============================================================ page */

export default function Landing() {
  const { status, user } = useAuth();
  const authed = status === 'authenticated';
  const [showcase, setShowcase] = useState(null);
  // signed-in members only see the opposite gender (as everywhere else), never themselves
  const visible = (showcase || []).filter((p) => !authed || p.gender !== user?.gender).slice(0, 4);
  useEffect(() => {
    api
      .get('/public/showcase')
      .then((r) => setShowcase(r.data.items))
      .catch(() => setShowcase([]));
  }, []);

  return (
    <div className="flex min-h-dvh flex-col bg-[#fdf8f0] font-sans">
      <Header authed={authed} />

      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-r from-[#fdf3e3] via-[#fbecd6] to-[#f7e2c2]">
        <HeroPhoto />
        <Flower className="pointer-events-none absolute -top-16 -left-14 hidden size-52 text-gold-300 sm:block" />
        <LeafSprig className="pointer-events-none absolute top-28 -left-3 hidden h-56 text-gold-300 sm:block" />
        <Flower className="pointer-events-none absolute top-64 -left-12 hidden size-40 text-gold-300 sm:block" petals={8} />
        <div className="relative mx-auto max-w-[1480px] px-4 pt-14 pb-28 sm:px-8 lg:px-12 lg:pt-[72px] lg:pb-[92px]">
          <div className="text-center lg:ml-[4%] lg:max-w-[700px]">
            <h1 className="font-display text-5xl leading-[1.08] font-bold text-maroon-600 sm:text-6xl xl:text-[3.85rem] xl:whitespace-nowrap">Find Your Life Partner</h1>
            <p className="mt-4 font-display text-2xl font-semibold text-ink sm:text-[1.8rem] xl:whitespace-nowrap">Trusted Tamil Matrimony for a Happy Life</p>
            <Lotus className="mt-5" />
            <img
              src="/hero.jpg"
              alt=""
              aria-hidden="true"
              onError={(e) => (e.currentTarget.style.display = 'none')}
              className="mt-6 aspect-[16/9] w-full rounded-2xl object-cover object-[35%_30%] shadow-lg ring-1 ring-gold-200 lg:hidden"
            />
          </div>
        </div>
      </section>

      <div className="relative -mt-[44px] px-4 sm:px-8">
        <HeroSearch />
      </div>

      {/* Trust strip */}
      <section className="mx-auto mt-6 w-full max-w-[1480px] px-4 sm:px-8 lg:px-9" aria-label="Why families trust us">
        <ul className="grid grid-cols-1 gap-y-5 rounded-2xl bg-gradient-to-r from-[#f9ead2] via-[#fbefdd] to-[#f9ead2] px-6 py-5 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-gold-300/70">
          {TRUST.map((t) => (
            <li key={t.lines.join()} className="flex items-center gap-5 lg:justify-center">
              <svg viewBox="0 0 24 24" className="size-11 shrink-0 fill-maroon-600 text-maroon-600" aria-hidden="true">
                {t.icon}
              </svg>
              <span className="text-[17px] leading-snug text-ink">
                {t.lines[0]}
                <br />
                {t.lines[1]}
                {t.soon && <span className="ml-2 rounded bg-white/70 px-1.5 py-0.5 align-middle text-[10px] font-semibold tracking-wide text-gold-700 uppercase">Soon</span>}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Recently joined + sidebar */}
      <section className="mx-auto grid w-full max-w-[1480px] gap-7 px-4 pt-8 pb-6 sm:px-8 lg:px-11 xl:grid-cols-[1fr_325px]">
        <div>
          <div className="mb-5 flex items-end justify-between">
            <h2 className="relative pb-2.5 font-display text-[2.15rem] font-semibold text-maroon-600">
              Recently Joined Profiles
              <span className="absolute bottom-0 left-0 h-[3px] w-[52px] rounded-full bg-maroon-600" />
            </h2>
            <Link to={authed ? '/discover?tab=new' : '/register'} className="mb-2 flex shrink-0 items-center gap-1.5 text-[16px] font-medium text-maroon-700 hover:underline">
              View All
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </Link>
          </div>
          {showcase === null ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="h-[21rem] animate-pulse rounded-xl bg-white/70" />
              ))}
            </div>
          ) : visible.length ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {visible.map((p) => (
                <ProfileTile key={p.key} p={p} authed={authed} />
              ))}
            </div>
          ) : (
            <div className="rounded-xl bg-white p-10 text-center text-maroon-900/60 ring-1 ring-maroon-900/5">New members appear here when they choose to be featured.</div>
          )}
        </div>
        <aside className="grid gap-5 sm:grid-cols-2 xl:grid-cols-1 xl:content-start">
          <HoroscopeCard />
          <WhyChooseUs />
        </aside>
      </section>

      <Lotus className="py-5" />

      <footer className="bg-maroon-600 text-cream">
        <div className="mx-auto flex max-w-[1480px] flex-col items-center justify-between gap-3 px-6 py-7 text-sm sm:flex-row lg:px-12">
          <span className="flex items-center gap-3">
            <LogoMark className="size-10" light />
            <span>
              © {new Date().getFullYear()} Kalyana Neram · <span className="font-tamil">கல்யாண நேரம்</span>
            </span>
          </span>
          <span className="flex flex-col items-center gap-1.5 text-cream/75 sm:items-end">
            <span>Your contact details are never shown without your permission.</span>
            <nav className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-cream/90" aria-label="Legal">
            <Link to="/terms" className="hover:underline">Terms of Use</Link>
            <Link to="/privacy" className="hover:underline">Privacy Policy</Link>
            <Link to="/disclaimer" className="hover:underline">Disclaimer</Link>
          </nav>
          </span>
        </div>
      </footer>
    </div>
  );
}
