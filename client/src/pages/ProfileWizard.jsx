import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api, { errorMessage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useOptions } from '../context/OptionsContext';
import { FamilyForm, PersonalForm, PhotoManager, PreferencesForm } from '../components/ProfileForms';
import { HoroscopeForm } from '../components/Horoscope';
import { LogoMark } from '../components/Logo';
import { Alert, Button, ErrorState, PageLoader, cx } from '../components/ui';

const STEPS = [
  { key: 'personal', short: 'Personal', title: 'Personal details', blurb: 'The essentials other members see first.' },
  { key: 'family', short: 'Family', title: 'Family details', blurb: 'A little about the people closest to you.' },
  { key: 'preferences', short: 'Preferences', title: 'Partner preferences', blurb: 'Helps us recommend people who fit — and who you fit.' },
  { key: 'photos', short: 'Photos', title: 'Photos', blurb: 'Optional, but profiles with photos receive far more interest.' },
  { key: 'horoscope', short: 'Horoscope', title: 'Horoscope', blurb: 'Optional — your jathagam details, Rasi chart and horoscope document.' },
];

const POINTS = ['Free registration', 'Every profile manually verified', 'You control who sees your photos'];

function CheckDot() {
  return (
    <span className="grid size-5 shrink-0 place-items-center rounded-full bg-gold-400 text-maroon-800" aria-hidden="true">
      <svg viewBox="0 0 24 24" className="size-3.5 fill-current">
        <path d="M9 16.2l-3.5-3.5L4 14.2l5 5 11-11-1.4-1.4z" />
      </svg>
    </span>
  );
}

/** Large line-art flower peeking from the bottom of the maroon panel. */
function PanelFlower() {
  return (
    <svg viewBox="-100 -100 200 200" className="pointer-events-none absolute -right-16 -bottom-20 size-72 text-gold-300/35" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
      <circle r="96" />
      <circle r="18" />
      {[0, 90, 180, 270].map((a) => (
        <path key={a} transform={`rotate(${a})`} d="M0 -18C14 -40 14 -66 0 -88C-14 -66 -14 -40 0 -18z" />
      ))}
      {[45, 135, 225, 315].map((a) => (
        <path key={a} transform={`rotate(${a})`} d="M0 -18C10 -34 10 -50 0 -62C-10 -50 -10 -34 0 -18z" />
      ))}
    </svg>
  );
}

function SidePanel({ published, completeness }) {
  return (
    <aside className="relative hidden overflow-hidden bg-maroon-600 px-10 py-10 text-cream lg:block">
      <div className="lg:sticky lg:top-28">
        <div className="flex items-center gap-3">
          <LogoMark className="size-11" light />
          <span className="font-display text-2xl font-bold text-cream">KalyanaNeram</span>
        </div>
        <h2 className="mt-10 font-display text-[2.6rem] leading-[1.12] font-bold text-white">
          {published ? (
            <>
              Keep your story <em className="font-serif font-semibold text-gold-300">shining</em>
            </>
          ) : (
            <>
              Begin your journey to <em className="font-serif font-semibold text-gold-300">forever</em>
            </>
          )}
        </h2>
        <p className="mt-4 max-w-sm text-[16px] leading-relaxed text-cream/85">
          {published ? 'An up-to-date profile gets noticed more — and helps our team verify you faster.' : 'Create your free profile in a few simple steps and start receiving verified matches.'}
        </p>
        <ul className="mt-8 space-y-3.5">
          {POINTS.map((t) => (
            <li key={t} className="flex items-center gap-3 text-[16px] text-cream/95">
              <CheckDot /> {t}
            </li>
          ))}
        </ul>
        <div className="mt-10 max-w-xs">
          <div className="mb-1.5 flex justify-between text-sm">
            <span className="text-cream/75">Profile strength</span>
            <span className="font-semibold text-gold-300">{completeness}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/15">
            <div className="h-full rounded-full bg-gold-400 transition-all duration-700" style={{ width: `${completeness}%` }} />
          </div>
        </div>
      </div>
      <PanelFlower />
    </aside>
  );
}

export default function ProfileWizard() {
  const { options } = useOptions();
  const { refreshMe } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');

  const load = useCallback(() => {
    setLoadError('');
    api
      .get('/profile/me')
      .then((r) => setData(r.data))
      .catch((err) => setLoadError(errorMessage(err)));
  }, []);
  useEffect(load, [load]);

  if (loadError) return <ErrorState message={loadError} onRetry={load} />;
  if (!data || !options) return <PageLoader label="Loading your profile…" />;

  const done = data.profile.completedSteps || [];
  const published = data.profile.isPublished;
  const firstIncomplete = STEPS.find((s) => !done.includes(s.key))?.key || 'personal';
  const current = STEPS.some((s) => s.key === params.get('step')) ? params.get('step') : firstIncomplete;
  const index = STEPS.findIndex((s) => s.key === current);
  const go = (key) => {
    setParams({ step: key });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const saved = async (next) => {
    setData(next);
    await refreshMe();
    const after = STEPS[index + 1];
    if (after) go(after.key);
  };

  const finish = async () => {
    const me = await refreshMe();
    navigate(me.profile?.isPublished ? '/dashboard' : `/profile/setup?step=${firstIncomplete}`);
  };

  return (
    <div className="-mx-4 -my-8 sm:mx-0 sm:my-0">
      <div className="grid overflow-hidden bg-[#fcf8f4] shadow-[0_24px_60px_-30px_rgba(43,18,22,.45)] ring-1 ring-maroon-900/5 sm:rounded-3xl lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <SidePanel published={published} completeness={data.profile.completeness} />

        <section className="px-5 py-8 sm:px-10 lg:px-14 lg:py-10">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-semibold tracking-wide text-gold-600 uppercase lg:invisible">{published ? 'Edit profile' : 'Create your profile'}</span>
            {published ? (
              <span className="text-ink/60">
                Profile is live ·{' '}
                <Link className="font-semibold text-maroon-600 hover:underline" to={`/profiles/${data.profile.profileCode}`}>
                  View my profile
                </Link>
              </span>
            ) : (
              <span className="text-ink/60">
                Profile strength <strong className="text-maroon-600">{data.profile.completeness}%</strong>
              </span>
            )}
          </div>

          <ol className="mt-6 grid grid-cols-5 gap-2 sm:gap-3" aria-label="Profile steps">
            {STEPS.map((s, i) => {
              const complete = done.includes(s.key);
              const active = s.key === current;
              return (
                <li key={s.key}>
                  <button onClick={() => go(s.key)} aria-current={active ? 'step' : undefined} className="group block w-full text-left">
                    <span className={cx('block h-1 rounded-full transition', active ? 'bg-maroon-600' : complete ? 'bg-gold-400' : 'bg-maroon-900/12 group-hover:bg-maroon-900/25')} />
                    <span className={cx('mt-2 block truncate text-xs font-semibold sm:text-sm', active ? 'text-maroon-700' : complete ? 'text-ink/70' : 'text-ink/45')}>
                      {complete && !active ? '✓ ' : `${i + 1}. `}
                      <span className="hidden sm:inline">{s.short}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>

          <h1 className="mt-8 font-display text-[2.2rem] leading-tight font-bold text-maroon-600 sm:text-[2.5rem]">{STEPS[index].title}</h1>
          <p className="mt-1 mb-6 text-ink/60">{STEPS[index].blurb}</p>

          {!published && index === 0 && (
            <Alert tone="info" className="mb-6">
              Complete <strong>Personal</strong>, <strong>Family</strong> and <strong>Preferences</strong> to publish your profile and start browsing matches.
            </Alert>
          )}

          {current === 'personal' && <PersonalForm profile={data.profile} onSaved={saved} submitLabel="Continue" />}
          {current === 'family' && <FamilyForm profile={data.profile} onSaved={saved} onBack={() => go('personal')} submitLabel="Continue" />}
          {current === 'preferences' && <PreferencesForm preferences={data.preferences} profile={data.profile} onSaved={saved} onBack={() => go('family')} submitLabel="Continue" />}
          {current === 'photos' && (
            <div className="space-y-6">
              <PhotoManager photos={data.photos} gender={data.profile.gender} onChange={() => api.get('/profile/me').then((r) => setData(r.data))} />
              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
                <Button variant="outline" size="lg" className="px-8" onClick={() => go('preferences')}>
                  Back
                </Button>
                <Button size="lg" className="px-8" onClick={() => go('horoscope')}>
                  {data.photos.length ? 'Continue' : 'Skip photos for now'}
                </Button>
              </div>
            </div>
          )}
          {current === 'horoscope' && (
            <div className="space-y-4">
              <HoroscopeForm
                profile={data.profile}
                submitLabel="Save & finish"
                onBack={() => go('photos')}
                onSaved={async (next) => {
                  setData(next);
                  await finish();
                }}
              />
              <p className="text-center text-sm">
                <button type="button" className="font-medium text-maroon-700 hover:underline" onClick={finish}>
                  Skip horoscope for now
                </button>
              </p>
            </div>
          )}

          <p className="mt-8 text-sm text-ink/55">
            Your details are only shared as your privacy settings allow. By continuing you agree to our{' '}
            <a href="/terms" target="_blank" rel="noopener" className="text-maroon-600 underline">Terms</a> and{' '}
            <a href="/privacy" target="_blank" rel="noopener" className="text-maroon-600 underline">Privacy Policy</a>.
          </p>
        </section>
      </div>
    </div>
  );
}
