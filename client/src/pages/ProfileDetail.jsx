import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { errorMessage } from '../lib/api';
import { PhotoFrame } from '../components/ProfileCard';
import { EmptyState, ErrorState, PageLoader, cx } from '../components/ui';
import { CRITERIA_LABEL, heightLabel, label, listLabel, minIncomeLabel } from '../lib/format';
import { ReportModal } from '../components/ReportModal';
import { VerificationStageBadge, VerificationSteps, shownStage } from '../components/VerificationStage';
import { VerificationRequest } from '../components/VerificationRequest';
import { formatMobile, logCall } from '../components/InterestActions';
import { GeneratedHoroscope, downloadHoroscopePdf } from '../components/Horoscope';
import { DOSHAM, NAKSHATRA, RASI, nakshatraText, rasiText } from '../lib/horoscope';

/* ------------------------------------------------------------------ small pieces */

function FlagIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-3.5 fill-current" aria-hidden="true">
      <path d="M5 3v18h2v-7h5l1 2h6V5h-6l-1-2H5z" />
    </svg>
  );
}

/** Label/value grid used inside the tabs. */
function FactGrid({ rows, cols = 3 }) {
  const visible = rows.filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (!visible.length) return <p className="text-sm text-maroon-900/50">Not added yet.</p>;
  return (
    <dl className={cx('grid gap-x-8 gap-y-4', cols === 3 ? 'sm:grid-cols-2 xl:grid-cols-3' : 'sm:grid-cols-2')}>
      {visible.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-4 border-b border-gold-200/70 pb-2">
          <dt className="shrink-0 text-sm font-medium text-maroon-600">{k}</dt>
          <dd className="text-right text-[15px] font-semibold text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ------------------------------------------------------------------ gallery */

function Gallery({ photos, name, gender, onReportPhoto }) {
  const [i, setI] = useState(0);
  const list = photos.length ? photos : [null];
  const current = list[Math.min(i, list.length - 1)];
  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-gold-50 ring-1 ring-gold-200/60">
        <PhotoFrame photo={current} name={name} gender={gender} />
        <span className="absolute top-3 left-3 rounded-md bg-white/85 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-maroon-900/70">
          PHOTO {Math.min(i, list.length - 1) + 1} OF {list.length}
        </span>
        {onReportPhoto && current && !current.locked && (
          <button
            onClick={() => onReportPhoto(current.id)}
            className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-1 text-xs text-white backdrop-blur hover:bg-black/60"
          >
            <FlagIcon /> Report photo
          </button>
        )}
      </div>
      {list.length > 1 && (
        <div className="grid grid-cols-4 gap-2" role="tablist" aria-label="Photos">
          {list.slice(0, 4).map((ph, idx) => (
            <button
              key={ph.id}
              role="tab"
              aria-selected={idx === i}
              aria-label={`Photo ${idx + 1}`}
              onClick={() => setI(idx)}
              className={cx('relative aspect-[4/3] overflow-hidden rounded-xl ring-2 transition', idx === i ? 'ring-maroon-500' : 'ring-transparent opacity-80 hover:opacity-100')}
            >
              <PhotoFrame photo={ph} name={name} gender={gender} compact />
              {ph.locked && <span className="absolute inset-0 grid place-items-center bg-white/60 text-xs font-medium text-maroon-900/70">Private</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ horoscope (tab) */

function BirthFacts({ p }) {
  const h = p.horoscope && !p.horoscope.locked ? p.horoscope : null;
  const rows = [
    ['Place of birth', p.birthPlace],
    ['Date of birth', h?.dateOfBirth && new Date(`${h.dateOfBirth}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })],
    ['Time of birth', h?.timeOfBirth],
    ['Star (Nakshatram)', h && nakshatraText(h.nakshatra)],
    ['Rasi', h && rasiText(h.rasi)],
    ['Lagnam', h && rasiText(h.lagnam)],
    ['Dosham', h && DOSHAM[h.dosham]],
  ];
  return (
    <div className="space-y-3">
      <h3 className="font-display text-xl font-semibold text-maroon-700">
        Birth &amp; horoscope · <span className="font-tamil text-lg">ஜாதக விவரம்</span>
      </h3>
      <FactGrid rows={rows} cols={2} />
      {p.horoscope?.locked && <p className="text-sm text-maroon-900/60">Full horoscope details are shared with connections only.</p>}
    </div>
  );
}

const hasHoroscopeSheet = (h) => Boolean(h && !h.locked && (h.document || h.rasi || h.nakshatra || h.lagnam || (h.chart && Object.keys(h.chart).length)));

function HoroscopeView({ h, name }) {
  if (!hasHoroscopeSheet(h)) return null;
  const doc = h.document;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-xl font-semibold text-maroon-700">
          Horoscope · <span className="font-tamil text-lg">ஜாதகம்</span>
          <span className="ml-2 align-middle text-xs font-normal text-maroon-900/50">{doc ? 'Uploaded by member' : 'Generated from member’s details'}</span>
        </h3>
        {doc ? (
          <a href={`${doc.url}&dl=1`} className="inline-flex items-center gap-2 rounded-xl bg-maroon-600 px-4 py-2 text-sm font-semibold text-white hover:bg-maroon-700">
            ⬇ Download horoscope
          </a>
        ) : (
          <button type="button" onClick={downloadHoroscopePdf} className="inline-flex items-center gap-2 rounded-xl bg-maroon-600 px-4 py-2 text-sm font-semibold text-white hover:bg-maroon-700">
            ⬇ Download PDF
          </button>
        )}
      </div>
      <GeneratedHoroscope name={name} h={h} document={doc} />
    </div>
  );
}

/* ------------------------------------------------------------------ actions */

function ActionButtons({ p, relationship, contact, onConnected, onReport }) {
  const [interest, setInterest] = useState(relationship.interest || { state: 'none' });
  const [saved, setSaved] = useState(Boolean(relationship.saved));
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [chatNote, setChatNote] = useState(false);
  const first = p.displayName.split(' ')[0];
  const connected = interest.state === 'connected';

  const run = async (key, fn, after) => {
    setBusy(key);
    setError('');
    try {
      const r = await fn();
      after?.(r?.data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy('');
    }
  };
  const setI = (d) => {
    setInterest(d);
    if (d?.state === 'connected') onConnected();
  };

  const btn = 'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-[15px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-60';
  let interestBtn;
  if (interest.state === 'none')
    interestBtn = (
      <button className={cx(btn, 'bg-maroon-600 text-white shadow-sm hover:bg-maroon-700')} disabled={busy === 'interest'} onClick={() => run('interest', () => api.post(`/interests/to/${p.profileCode}`, {}), setI)}>
        Send Interest
      </button>
    );
  else if (interest.state === 'sent')
    interestBtn = (
      <button className={cx(btn, 'bg-gold-100 text-maroon-800 ring-1 ring-gold-300 hover:bg-gold-50')} disabled={busy === 'interest'} onClick={() => run('interest', () => api.post(`/interests/${interest.id}/withdraw`), setI)} title="Tap to withdraw">
        ✓ Interest sent
      </button>
    );
  else if (interest.state === 'received')
    interestBtn = (
      <button className={cx(btn, 'bg-maroon-600 text-white shadow-sm hover:bg-maroon-700')} disabled={busy === 'interest'} onClick={() => run('interest', () => api.post(`/interests/${interest.id}/respond`, { action: 'accept' }), setI)}>
        Accept interest
      </button>
    );
  else if (connected) interestBtn = <span className={cx(btn, 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200')}>✓ Connected</span>;
  else interestBtn = <span className={cx(btn, 'bg-sand text-maroon-900/60')}>Interest declined</span>;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {interestBtn}
        <button
          className={cx(btn, saved ? 'bg-maroon-600 text-white' : 'text-maroon-700 ring-1 ring-maroon-600/40 hover:bg-maroon-50')}
          aria-pressed={saved}
          disabled={busy === 'save'}
          onClick={() => run('save', () => (saved ? api.delete(`/shortlist/${p.profileCode}`) : api.put(`/shortlist/${p.profileCode}`)), () => setSaved(!saved))}
        >
          <svg viewBox="0 0 24 24" className="size-4" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M12 21l-1.5-1.3C5.4 15.1 2 12 2 8.2 2 5.1 4.4 3 7.3 3c1.7 0 3.4.8 4.7 2.1C13.3 3.8 15 3 16.7 3 19.6 3 22 5.1 22 8.2c0 3.8-3.4 6.9-8.5 11.5L12 21z" />
          </svg>
          {saved ? 'Shortlisted' : 'Shortlist'}
        </button>
        {contact?.mobile ? (
          <a href={`tel:${contact.mobile}`} onClick={() => logCall(p.profileCode)} className={cx(btn, 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700')}>
            📞 Call
          </a>
        ) : (
          <button className={cx(btn, 'bg-emerald-600/50 text-white')} disabled title="Available after your interest is accepted">
            📞 Call
          </button>
        )}
        <button className={cx(btn, 'text-maroon-700 ring-1 ring-maroon-600/40 hover:bg-maroon-50')} onClick={() => setChatNote(true)}>
          Chat
        </button>
      </div>
      {interest.state === 'received' && (
        <button className="text-sm font-medium text-maroon-700 hover:underline" disabled={busy === 'interest'} onClick={() => run('interest', () => api.post(`/interests/${interest.id}/respond`, { action: 'decline' }), setI)}>
          Decline {first}&apos;s interest
        </button>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sand/70 px-4 py-3 text-sm">
        {contact?.mobile ? (
          <span className="text-maroon-900/80">
            📞 <strong className="text-ink">{formatMobile(contact.mobile)}</strong> — {connected ? <>you&apos;re connected with {first}.</> : <>{first} shares this number with all members.</>}
          </span>
        ) : (
          <span className="flex items-center gap-2 text-maroon-900/70">
            🔒 Contact details are visible after {interest.state === 'received' ? 'you accept the interest' : `${first} accepts your interest`}.
          </span>
        )}
        <button onClick={onReport} className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:underline">
          <FlagIcon /> Report profile
        </button>
      </div>
      {chatNote && <p className="text-sm text-maroon-900/60">💬 Chat is coming soon. Meanwhile, connected members can call each other.</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ sidebar */

function Compatibility({ p }) {
  if (p.matchPercent == null) return null;
  const total = p.preferenceCount || 0;
  const matched = p.matchedOn?.length || 0;
  const pronoun = p.gender === 'female' ? 'She' : 'He';
  return (
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-maroon-600 to-maroon-800 p-6 text-cream shadow-[0_18px_40px_-20px_rgba(90,20,32,.7)]">
      <p className="text-xs font-semibold tracking-[.2em] text-gold-300 uppercase">Compatibility</p>
      <p className="mt-1 font-display text-6xl font-bold">{p.matchPercent}%</p>
      <p className="mt-2 text-sm text-cream/85">{total ? `${pronoun} matches ${matched} of your ${total} partner preferences.` : 'Set your partner preferences to see how well you match.'}</p>
      <Link to="/horoscope" className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-cream px-4 py-2 text-sm font-semibold text-maroon-700 hover:bg-white">
        Check Porutham →
      </Link>
    </section>
  );
}

function SimilarProfiles({ code }) {
  const [items, setItems] = useState(null);
  useEffect(() => {
    api
      .get(`/profiles/${code}/similar`)
      .then((r) => setItems(r.data.items))
      .catch(() => setItems([]));
  }, [code]);
  if (items && !items.length) return null;
  return (
    <section className="card p-6">
      <h2 className="mb-4 font-display text-2xl font-semibold text-maroon-700">Similar Profiles</h2>
      {!items ? (
        <p className="text-sm text-maroon-900/50">Loading…</p>
      ) : (
        <ul className="space-y-3">
          {items.map((s) => (
            <li key={s.profileCode}>
              <Link to={`/profiles/${s.profileCode}`} className="flex items-center gap-3 rounded-xl p-1.5 transition hover:bg-gold-50">
                <span className="size-12 shrink-0 overflow-hidden rounded-xl">
                  <PhotoFrame photo={s.photo} name={s.displayName} gender={s.gender} compact />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-ink">
                    {s.displayName}, {s.age}
                  </span>
                  <span className="block truncate text-sm text-maroon-900/60">{[s.occupation, s.city].filter(Boolean).join(' · ')}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ page */

const TABS = [
  ['about', 'About'],
  ['family', 'Family'],
  ['horoscope', 'Horoscope'],
  ['preference', 'Partner Preference'],
];

/** Shortcut cards in the top card, so people notice the details further down the page. */
function DetailShortcuts({ first, items, onOpen }) {
  return (
    <div>
      <p className="mb-2.5 text-sm font-semibold text-maroon-700">
        Explore more about {first} <span aria-hidden="true">↓</span>
      </p>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {items.map(({ key, icon, title, preview }) => (
          <button
            key={key}
            type="button"
            onClick={() => onOpen(key)}
            className="group flex flex-col items-start gap-1 rounded-xl border border-gold-200 bg-white px-3.5 py-3 text-left transition hover:-translate-y-0.5 hover:border-gold-400 hover:shadow-[0_10px_24px_-14px_rgba(123,30,46,.45)]"
          >
            <span className="flex items-center gap-2 text-[15px] font-semibold text-maroon-700">
              <span className="grid size-7 place-items-center rounded-full bg-maroon-50 text-sm" aria-hidden="true">
                {icon}
              </span>
              {title}
            </span>
            <span className="line-clamp-2 text-xs text-maroon-900/65">{preview}</span>
            <span className="mt-auto pt-1 text-xs font-semibold text-gold-600 group-hover:text-maroon-700">View details →</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export default function ProfileDetail() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState({ loading: true, data: null, error: '', notFound: false });
  const [report, setReport] = useState(null); // { photoId? } while the report dialog is open
  const [tab, setTab] = useState('about');
  const tabsRef = useRef(null);
  const openTab = (k) => {
    setTab(k);
    requestAnimationFrame(() => tabsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: !s.data, error: '' }));
    api
      .get(`/profiles/${code}`)
      .then((r) => setState({ loading: false, data: r.data, error: '', notFound: false }))
      .catch((err) => {
        const status = err.response?.status;
        setState({ loading: false, data: null, error: errorMessage(err), notFound: status === 404 || status === 422 });
      });
  }, [code]);
  useEffect(() => {
    setTab('about');
    setState({ loading: true, data: null, error: '', notFound: false });
    load();
  }, [load]);

  if (state.loading) return <PageLoader label="Loading profile…" />;
  if (state.notFound) {
    return <EmptyState title="Profile not available" body="This profile may have been hidden, deactivated or removed." action={<Link className="font-medium text-maroon-700 hover:underline" to="/discover">Back to Discover</Link>} />;
  }
  if (state.error) return <ErrorState message={state.error} onRetry={load} />;

  const { profile: p, relationship, contact } = state.data;
  const fam = p.family || {};
  const pref = p.preferences;
  const first = p.displayName.split(' ')[0];
  const h = p.horoscope && !p.horoscope.locked ? p.horoscope : null;
  const siblings = (n, m) => (n == null ? undefined : n === 0 ? 'None' : `${n}${m ? ` (${m} married)` : ''}`);

  const tiles = [
    ['Age', `${p.age} yrs`],
    [
      'Date of birth',
      p.dateOfBirth ? new Date(`${p.dateOfBirth}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : p.dobLocked ? '🔒 After connecting' : '—',
      p.dobLocked ? 'Visible once you are connected' : undefined,
    ],
    ['Height', heightLabel(p.heightCm).split(' · ')[0]],
    ['Religion', p.religion],
    ['Mother tongue', p.motherTongue],
    ['Community', p.community || '—'],
    ['Star', h?.nakshatra ? NAKSHATRA[h.nakshatra][1] : '—'],
    ['Rasi', h?.rasi ? RASI[h.rasi].en : '—', h?.rasi ? `${RASI[h.rasi].ta} · ${RASI[h.rasi].en} (${RASI[h.rasi].west})` : p.horoscope?.locked ? 'Shared after connecting' : undefined],
    ['Marital status', label(p.maritalStatus)],
    ['Education', p.educationDetail || label(p.educationLevel)],
    ['Profession', p.occupation || label(p.occupationSector)],
    ['Monthly income', p.monthlyIncome && p.monthlyIncome !== 'prefer_not_to_say' ? label(p.monthlyIncome) : 'Not specified'],
  ];

  const sibCount = fam.siblings?.length ?? (fam.brothers != null || fam.sisters != null ? (fam.brothers || 0) + (fam.sisters || 0) : null);
  const shortcuts = [
    {
      key: 'about',
      icon: '👤',
      title: 'About',
      preview: [label(p.maritalStatus), label(p.diet), p.monthlyIncome && p.monthlyIncome !== 'prefer_not_to_say' ? label(p.monthlyIncome) : null].filter(Boolean).join(' · ') || 'Lifestyle & career',
    },
    {
      key: 'family',
      icon: '👨‍👩‍👧',
      title: 'Family',
      preview: [fam.familyType && `${label(fam.familyType)} family`, sibCount != null && (sibCount ? `${sibCount} sibling${sibCount > 1 ? 's' : ''}` : 'No siblings'), fam.familyLocation].filter(Boolean).join(' · ') || 'Parents & siblings',
    },
    {
      key: 'horoscope',
      icon: '🪔',
      title: 'Horoscope',
      preview: p.horoscope?.locked
        ? 'Shared after connecting'
        : h
          ? [h.nakshatra && `Star: ${NAKSHATRA[h.nakshatra][1]}`, h.rasi && `Rasi: ${rasiText(h.rasi).split(' · ').pop()}`, h.document && 'Jathagam uploaded'].filter(Boolean).join(' · ') || 'Birth chart'
          : 'Not added yet',
    },
    {
      key: 'preference',
      icon: '💞',
      title: 'Partner Preference',
      preview: pref ? [`Age ${pref.ageMin}–${pref.ageMax}`, pref.religions?.length ? listLabel(pref.religions) : null].filter(Boolean).join(' · ') : 'Not added yet',
    },
  ];

  return (
    <div className="space-y-6">
      <button onClick={() => navigate(-1)} className="text-sm font-medium text-maroon-700 hover:underline">
        ← Back to matches
      </button>
      {relationship.isOwner && (
        <div className="rounded-xl bg-gold-50 px-4 py-3 text-sm text-maroon-900/80 ring-1 ring-gold-200">
          This is how other members see your profile.{' '}
          <Link to="/profile/setup" className="font-medium text-maroon-700 underline">
            Edit profile
          </Link>
        </div>
      )}

      {/* ---------- top card ---------- */}
      <section className="card grid gap-8 p-5 sm:p-7 lg:grid-cols-[minmax(0,380px)_1fr]">
        <Gallery photos={p.photos} name={p.displayName} gender={p.gender} onReportPhoto={relationship.isOwner ? null : (photoId) => setReport({ photoId })} />

        <div className="flex flex-col gap-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold tracking-[.18em] text-gold-600 uppercase">
                Profile ID {p.profileCode} · {p.activity}
              </p>
              <VerificationStageBadge stage={shownStage(p.verificationStage)} variant="solid" />
            </div>
            <h1 className="mt-1 font-display text-4xl font-bold text-maroon-600 sm:text-5xl">
              {p.displayName}, {p.age}
            </h1>
            <p className="mt-1 text-lg text-maroon-900/70">{[p.occupation, [p.city, p.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</p>
            <div className="mt-3">
              <VerificationSteps stage={shownStage(p.verificationStage)} />
            </div>
            {relationship.isOwner && <VerificationRequest stage={p.verificationStage} />}
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
            {tiles.map(([k, v, title]) => (
              <div key={k} className="rounded-xl bg-sand/70 px-4 py-3" title={title}>
                <p className="text-xs font-medium text-maroon-600">{k}</p>
                <p className="mt-0.5 truncate font-semibold text-ink">{v || '—'}</p>
              </div>
            ))}
          </div>

          {!relationship.isOwner && <ActionButtons p={p} relationship={relationship} contact={contact} onConnected={load} onReport={() => setReport({})} />}

          <DetailShortcuts first={first} items={shortcuts} onOpen={openTab} />
        </div>
      </section>

      {/* ---------- tabs + sidebar ---------- */}
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <section ref={tabsRef} className="card scroll-mt-24 overflow-hidden">
          <div className="flex gap-1 overflow-x-auto border-b border-maroon-900/10 px-3 sm:px-5" role="tablist">
            {TABS.map(([k, l]) => (
              <button
                key={k}
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={cx('shrink-0 border-b-2 px-3 py-4 text-[15px] font-medium transition', tab === k ? 'border-maroon-600 text-maroon-700' : 'border-transparent text-maroon-900/60 hover:text-maroon-800')}
              >
                {l}
              </button>
            ))}
          </div>

          <div className="space-y-6 p-5 sm:p-7" role="tabpanel">
            {tab === 'about' && (
              <>
                <div>
                  <h2 className="font-display text-2xl font-semibold text-maroon-700">About {first}</h2>
                  <p className="mt-2 leading-relaxed whitespace-pre-line text-maroon-900/80">{p.about || `${first} hasn't written about themself yet.`}</p>
                </div>
                <FactGrid
                  rows={[
                    ['Education', [label(p.educationLevel), p.educationDetail].filter(Boolean).join(', ')],
                    ['Employed in', label(p.occupationSector)],
                    ['Monthly income', p.monthlyIncome && p.monthlyIncome !== 'prefer_not_to_say' ? label(p.monthlyIncome) : 'Not specified'],
                    ['Diet', label(p.diet)],
                    ['Marital status', label(p.maritalStatus)],
                    ['Languages', p.motherTongue],
                    ['Physical status', [label(p.physicalStatus), p.disabilityDetails].filter(Boolean).join(' — ')],
                    ['Smoking', label(p.smoking)],
                    ['Drinking', label(p.drinking)],
                    ['Lives in', [p.city, p.state, p.country].filter(Boolean).join(', ')],
                    ['Place of birth', p.birthPlace],
                    ['Profile by', p.profileCreatedBy === 'self' ? 'Self' : label(p.profileCreatedBy)],
                  ]}
                />
              </>
            )}

            {tab === 'family' && (
              <>
                <FactGrid
                  cols={2}
                  rows={[
                    ["Father's name", fam.fatherName],
                    ["Father's occupation", fam.fatherOccupation],
                    ["Mother's name", fam.motherName],
                    ["Mother's occupation", fam.motherOccupation],
                    ...(fam.siblings?.length || fam.hasSiblings === false
                      ? [['Siblings', fam.siblings?.length ? String(fam.siblings.length) : 'None']]
                      : [
                          ['Brothers', siblings(fam.brothers, fam.brothersMarried)],
                          ['Sisters', siblings(fam.sisters, fam.sistersMarried)],
                        ]),
                    ['Family type', label(fam.familyType)],
                    ['Family status', label(fam.familyStatus)],
                    ['Family location', fam.familyLocation],
                  ]}
                />
                {fam.siblings?.length > 0 && (
                  <div>
                    <h3 className="mb-3 font-display text-xl font-semibold text-maroon-700">Siblings</h3>
                    <ul className="grid gap-2.5 sm:grid-cols-2">
                      {fam.siblings.map((x, i) => (
                        <li key={i} className="flex items-center gap-3 rounded-xl bg-sand/70 px-4 py-3">
                          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-maroon-600 text-sm font-semibold text-white">{x.relation === 'brother' ? 'B' : 'S'}</span>
                          <span className="min-w-0">
                            <span className="block truncate font-semibold text-ink">
                              {x.name || (x.relation === 'brother' ? 'Brother' : 'Sister')}
                              {x.age != null && <span className="font-normal text-maroon-900/60">, {x.age} yrs</span>}
                            </span>
                            <span className="block text-sm text-maroon-900/60">
                              {[x.relation === 'brother' ? 'Brother' : 'Sister', label(x.status)].filter(Boolean).join(' · ')}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {fam.aboutFamily && (
                  <div>
                    <h3 className="font-display text-xl font-semibold text-maroon-700">About the family</h3>
                    <p className="mt-2 leading-relaxed whitespace-pre-line text-maroon-900/80">{fam.aboutFamily}</p>
                  </div>
                )}
              </>
            )}

            {tab === 'horoscope' && (
              <>
                {!hasHoroscopeSheet(p.horoscope) && <BirthFacts p={p} />}
                <HoroscopeView h={p.horoscope} name={p.displayName} />
              </>
            )}

            {tab === 'preference' &&
              (pref ? (
                <FactGrid
                  cols={2}
                  rows={[
                    ['Age', `${pref.ageMin} – ${pref.ageMax} yrs`],
                    ['Height', pref.heightMinCm || pref.heightMaxCm ? `${heightLabel(pref.heightMinCm).split(' · ')[0] || 'Any'} – ${heightLabel(pref.heightMaxCm).split(' · ')[0] || 'Any'}` : 'Open to all'],
                    ['Marital status', listLabel(pref.maritalStatuses)],
                    ['Religion', listLabel(pref.religions)],
                    ['Community', listLabel(pref.communities)],
                    ['Mother tongue', listLabel(pref.motherTongues)],
                    ['Education', listLabel(pref.educationLevels)],
                    ['Profession', listLabel(pref.occupationSectors)],
                    ['Location', listLabel([...(pref.cities || []), ...(pref.states || []), ...(pref.countries || [])])],
                    ['Diet', listLabel(pref.diets)],
                    ['Physical status', listLabel(pref.physicalStatuses)],
                    ['Smoking', listLabel(pref.smoking)],
                    ['Drinking', listLabel(pref.drinking)],
                    ['Monthly income', minIncomeLabel(pref.minMonthlyIncome)],
                    ['Must-haves', pref.mandatory?.length ? pref.mandatory.map((c) => CRITERIA_LABEL[c]).join(', ') : undefined],
                    ['Other', pref.otherPreferences],
                  ]}
                />
              ) : (
                <p className="text-sm text-maroon-900/50">No partner preferences added yet.</p>
              ))}
          </div>
        </section>

        <aside className="space-y-6">
          <Compatibility p={p} />
          {!relationship.isOwner && <SimilarProfiles code={p.profileCode} />}
        </aside>
      </div>

      {report && <ReportModal open onClose={() => setReport(null)} profileCode={p.profileCode} name={p.displayName} photoId={report.photoId} />}
    </div>
  );
}
