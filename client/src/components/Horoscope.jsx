import { useRef, useState } from 'react';
import api, { errorMessage, fieldErrors } from '../lib/api';
import { BODIES, DOSHAM, RASI, RASI_KEYS, SOUTH_INDIAN_LAYOUT, houseOptions, nakshatraOptions, rasiOptions } from '../lib/horoscope';
import { Alert, Button, SelectInput, TextInput, cx } from './ui';

/**
 * South-Indian style Rasi chart: the 12 signs sit in fixed squares around the edge, planets are
 * written inside the sign they occupy, and the Lagnam square is marked with a diagonal line.
 */
export function SouthIndianChart({ chart = {}, title = 'ராசி', subtitle = 'Rasi chart', className = '', initialLang = 'ta' }) {
  const [lang, setLang] = useState(initialLang);
  const inHouse = (h) => BODIES.filter((b) => Number(chart[b.key]) === h);
  const lagnaHouse = Number(chart.lagna) || null;
  return (
    <figure className={cx('space-y-2', className)}>
      <div className="no-print flex justify-end gap-1 text-xs" role="group" aria-label="Chart language">
        {[
          ['ta', 'தமிழ்'],
          ['en', 'English'],
        ].map(([k, l]) => (
          <button
            key={k}
            type="button"
            aria-pressed={lang === k}
            onClick={() => setLang(k)}
            className={cx('rounded-md px-2 py-0.5', lang === k ? 'bg-maroon-600 text-white' : 'text-maroon-700 ring-1 ring-maroon-600/30')}
          >
            {l}
          </button>
        ))}
      </div>
      <div
        className="grid aspect-square w-full max-w-[420px] grid-cols-4 grid-rows-4 overflow-hidden rounded-xl border-2 border-gold-500 bg-[#fffaf0]"
        role="img"
        aria-label={`Rasi chart: ${BODIES.filter((b) => chart[b.key]).map((b) => `${b.name} in ${RASI[RASI_KEYS[chart[b.key] - 1]].en}`).join(', ') || 'no planets entered'}`}
      >
        {SOUTH_INDIAN_LAYOUT.map(({ house, row, col }) => {
          const sign = RASI[RASI_KEYS[house - 1]];
          const bodies = inHouse(house);
          return (
            <div key={house} style={{ gridRow: row, gridColumn: col }} className="relative border border-gold-400/70 p-1">
              {lagnaHouse === house && (
                <svg className="pointer-events-none absolute inset-0 h-full w-full text-maroon-500/50" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  <line x1="0" y1="0" x2="28" y2="28" stroke="currentColor" strokeWidth="2" />
                </svg>
              )}
              <span className={cx('block text-[9px] leading-tight text-gold-700 sm:text-[10px]', lang === 'ta' && 'font-tamil')}>{lang === 'ta' ? sign.ta : sign.en}</span>
              <div className="mt-0.5 flex flex-wrap justify-center gap-x-1 gap-y-0 text-center">
                {bodies.map((b) => (
                  <span key={b.key} title={b.name} className={cx('text-[12px] leading-tight font-bold sm:text-[13px]', b.key === 'lagna' ? 'text-maroon-500' : 'text-maroon-800', lang === 'ta' && 'font-tamil')}>
                    {lang === 'ta' ? b.ta : b.en}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
        <div style={{ gridRow: '2 / span 2', gridColumn: '2 / span 2' }} className="flex flex-col items-center justify-center border border-gold-400/70 bg-gradient-to-br from-gold-50 to-[#fffaf0] text-center">
          <span className="font-tamil text-xl font-semibold text-maroon-700">{title}</span>
          <span className="text-xs text-maroon-900/60">{subtitle}</span>
        </div>
      </div>
      <figcaption className="text-[11px] text-maroon-900/55">
        {BODIES.map((b) => `${lang === 'ta' ? b.ta : b.en} = ${lang === 'ta' ? b.taName : b.name}`).join(' · ')}
      </figcaption>
    </figure>
  );
}

/** Opens the browser's print dialog for one horoscope sheet (choose "Save as PDF" to download). */
export function downloadHoroscopePdf() {
  document.body.classList.add('printing-horoscope');
  const done = () => {
    document.body.classList.remove('printing-horoscope');
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  setTimeout(() => window.print(), 50);
}

const fmtDob = (iso) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');
const fmtTime = (t) => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

/**
 * Generated jathagam sheet: built from the details and Rasi chart the member entered.
 * Printable (A4) via downloadHoroscopePdf().
 */
/** The horoscope sheet. With `document` (the member's uploaded jathagam) the upload takes the chart's place inside the same template. */
export function GeneratedHoroscope({ name, h, printable = true, document: doc = null }) {
  const rows = [
    ['பெயர் · Name', name],
    ['பிறந்த தேதி · Date of birth', fmtDob(h.dateOfBirth)],
    ['பிறந்த நேரம் · Time of birth', fmtTime(h.timeOfBirth)],
    ['பிறந்த இடம் · Place of birth', h.birthPlace],
    ['ராசி · Rasi', h.rasi && `${RASI[h.rasi].ta} · ${RASI[h.rasi].en}`],
    ['நட்சத்திரம் · Star', h.nakshatra && nakshatraOptions().find((o) => o.value === h.nakshatra)?.label],
    ['லக்னம் · Lagnam', h.lagnam && `${RASI[h.lagnam].ta} · ${RASI[h.lagnam].en}`],
    ['தோஷம் · Dosham', h.dosham && DOSHAM[h.dosham]],
  ].filter(([, v]) => v);
  return (
    <div className={cx('rounded-2xl border-2 border-gold-400 bg-[#fffaf0] p-5 sm:p-7', printable && 'print-area')}>
      <div className="mb-4 flex items-center justify-between gap-3 border-b border-gold-300 pb-3">
        <div className="flex items-center gap-3">
          <img src="/logo-mark.png" alt="" className="size-12 object-contain" />
          <div>
            <p className="font-tamil text-xl font-semibold text-maroon-700">ஜாதகம்</p>
            <p className="text-xs tracking-widest text-maroon-900/55 uppercase">Horoscope · Kalyana Neram</p>
          </div>
        </div>
        <span className="font-tamil text-sm text-gold-700">சுபம்</span>
      </div>
      <div className={cx('grid gap-6', doc?.kind === 'pdf' ? '' : 'md:grid-cols-[1fr_minmax(0,360px)]')}>
        <dl className="space-y-2.5">
          {rows.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[minmax(0,11rem)_1fr] gap-3 border-b border-dotted border-gold-300/70 pb-1.5 text-sm">
              <dt className="font-tamil text-maroon-900/60">{k}</dt>
              <dd className="font-medium text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        {doc ? (
          <UploadedChart doc={doc} name={name} />
        ) : (
          h.chart && Object.keys(h.chart).length > 0 && <SouthIndianChart chart={h.chart} />
        )}
      </div>
      <p className="mt-4 text-[10px] text-maroon-900/45">
        {doc ? 'Birth chart uploaded by the member.' : 'Generated from the details entered by the member.'} Please verify with the original horoscope before matching.
      </p>
    </div>
  );
}

function UploadedChart({ doc, name }) {
  return (
    <figure className="space-y-1.5">
      <figcaption className="text-center font-tamil text-sm text-maroon-900/60">ஜாதக கட்டம் · Birth chart</figcaption>
      {doc.kind === 'pdf' ? (
        <iframe title={`Horoscope of ${name}`} src={doc.url} className="h-[560px] w-full rounded-lg border-2 border-gold-400 bg-white" />
      ) : (
        <a href={doc.url} target="_blank" rel="noreferrer" className="block">
          <img src={doc.url} alt={`Birth chart of ${name}`} className="mx-auto max-h-[520px] w-full rounded-lg border-2 border-gold-400 bg-white object-contain" />
        </a>
      )}
    </figure>
  );
}

/** Owner's horoscope editor: details, birth chart (house per planet) with live preview, document upload. */
export function HoroscopeForm({ profile, onSaved, onBack, submitLabel = 'Save horoscope' }) {
  const h = profile.horoscope || {};
  const [v, setV] = useState({
    timeOfBirth: h.timeOfBirth || '',
    rasi: h.rasi || '',
    nakshatra: h.nakshatra || '',
    lagnam: h.lagnam || '',
    dosham: h.dosham || '',
    visibility: h.visibility || 'members',
  });
  const [chart, setChart] = useState(h.chart || {});
  const [doc, setDoc] = useState(h.document || null);
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState({ tone: '', text: '' });
  const [busy, setBusy] = useState(null);
  const fileRef = useRef(null);
  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.value }));
  const audience = profile.gender === 'male' ? 'brides' : 'grooms';
  const [tab, setTab] = useState(h.document ? 'upload' : 'generate');
  const preview = {
    ...v,
    chart: Object.fromEntries(Object.entries(chart).filter(([, x]) => x)),
    dateOfBirth: profile.dob ? new Date(profile.dob).toISOString().slice(0, 10) : undefined,
    birthPlace: profile.birthPlace,
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy('save');
    setErrors({});
    setMsg({});
    try {
      const cleanChart = Object.fromEntries(Object.entries(chart).filter(([, x]) => x));
      const { data } = await api.put('/profile/me/horoscope', { ...v, chart: cleanChart });
      setMsg({ tone: 'success', text: 'Horoscope saved.' });
      onSaved?.(data);
    } catch (err) {
      setErrors(fieldErrors(err));
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  };
  const upload = async (file) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return setMsg({ tone: 'error', text: 'File must be 5 MB or smaller.' });
    setBusy('upload');
    setMsg({});
    try {
      const fd = new FormData();
      fd.append('document', file);
      const { data } = await api.post('/profile/me/horoscope/document', fd);
      setDoc(data.profile.horoscope?.document || null);
      setMsg({ tone: 'success', text: 'Horoscope document uploaded.' });
    } catch (err) {
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(null);
    }
    return undefined;
  };
  const removeDoc = async () => {
    setBusy('remove');
    try {
      await api.delete('/profile/me/horoscope/document');
      setDoc(null);
    } finally {
      setBusy(null);
    }
  };

  return (
    <form onSubmit={save} className="space-y-8" noValidate>
      <Alert tone="info">Optional. Either <strong>generate</strong> a horoscope from your birth details and Rasi chart, or <strong>upload</strong> your own jathagam. If you upload one, it's shown on your profile instead of the generated one.</Alert>

      <div className="flex gap-2" role="tablist">
        {[
          ['generate', '✨ Generate horoscope'],
          ['upload', '⬆ Upload horoscope'],
        ].map(([k, l]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={cx('rounded-xl px-4 py-2 text-sm font-medium transition', tab === k ? 'bg-maroon-600 text-white' : 'text-maroon-800 ring-1 ring-maroon-900/15 hover:bg-maroon-50')}
          >
            {l}
          </button>
        ))}
      </div>

      {tab === 'generate' && (
      <>
      <section className="space-y-4">
        <h3 className="border-b border-gold-200 pb-1 font-serif text-xl font-semibold text-maroon-700">Birth details</h3>
        <p className="text-sm text-maroon-900/60">Date and place of birth come from your profile{profile.birthPlace ? '' : ' (add your place of birth in “About you”)'}.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="Time of birth" type="time" value={v.timeOfBirth} onChange={set('timeOfBirth')} error={errors.timeOfBirth} hint="As written in your horoscope" />
          <SelectInput label="Rasi (moon sign)" options={rasiOptions()} value={v.rasi} onChange={set('rasi')} error={errors.rasi} />
          <SelectInput label="Nakshatram (star)" options={nakshatraOptions()} value={v.nakshatra} onChange={set('nakshatra')} error={errors.nakshatra} />
          <SelectInput label="Lagnam" options={rasiOptions()} value={v.lagnam} onChange={set('lagnam')} error={errors.lagnam} />
          <SelectInput label="Dosham" options={Object.entries(DOSHAM).map(([value, label]) => ({ value, label }))} value={v.dosham} onChange={set('dosham')} error={errors.dosham} />
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="border-b border-gold-200 pb-1 font-serif text-xl font-semibold text-maroon-700">Rasi chart (ராசி கட்டம்)</h3>
        <p className="text-sm text-maroon-900/65">For each planet, choose the rasi square it sits in on your horoscope. The chart updates as you go.</p>
        <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
          <div className="grid gap-3 sm:grid-cols-2">
            {BODIES.map((b) => (
              <SelectInput
                key={b.key}
                label={`${b.name} · ${b.taName}`}
                options={houseOptions()}
                placeholder="Not set"
                value={chart[b.key] ?? ''}
                onChange={(e) => setChart((c) => ({ ...c, [b.key]: e.target.value ? Number(e.target.value) : undefined }))}
              />
            ))}
            {errors.chart && <p className="text-sm text-red-600 sm:col-span-2">{errors.chart}</p>}
          </div>
          <SouthIndianChart chart={chart} />
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="border-b border-gold-200 pb-1 font-serif text-xl font-semibold text-maroon-700">Preview of your generated horoscope</h3>
        <GeneratedHoroscope name={profile.displayName} h={preview} printable={false} />
      </section>
      </>
      )}

      {tab === 'upload' && (
      <section className="space-y-4">
        <h3 className="border-b border-gold-200 pb-1 font-serif text-xl font-semibold text-maroon-700">Horoscope document</h3>
        <p className="text-sm text-maroon-900/65">Upload a photo or PDF of your jathagam (max 5 MB). Photos are re-processed and hidden data is removed.</p>
        {doc ? (
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-sand/60 px-4 py-3">
            <span className="text-sm font-medium text-maroon-900">{doc.kind === 'pdf' ? '📄 PDF uploaded' : '🖼️ Image uploaded'}</span>
            <a href={doc.url} target="_blank" rel="noreferrer" className="text-sm font-medium text-maroon-700 underline">
              View
            </a>
            <Button size="sm" variant="outline" loading={busy === 'upload'} onClick={() => fileRef.current?.click()}>
              Replace
            </Button>
            <Button size="sm" variant="ghost" className="text-red-700" loading={busy === 'remove'} onClick={removeDoc}>
              Remove
            </Button>
          </div>
        ) : (
          <Button variant="outline" loading={busy === 'upload'} onClick={() => fileRef.current?.click()}>
            Upload horoscope (photo or PDF)
          </Button>
        )}
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={(e) => (upload(e.target.files?.[0]), (e.target.value = ''))} />
        {doc && <p className="text-sm text-emerald-700">Your uploaded horoscope is shown on your profile (instead of a generated one).</p>}
        {doc && (
          <div className="space-y-3 pt-2">
            <h3 className="border-b border-gold-200 pb-1 font-serif text-xl font-semibold text-maroon-700">How it looks on your profile</h3>
            <GeneratedHoroscope name={profile.displayName} h={preview} document={doc} printable={false} />
          </div>
        )}
      </section>
      )}

      <section className="space-y-2">
        <SelectInput
          label="Who can see my horoscope"
          options={[
            { value: 'members', label: `All ${audience}` },
            { value: 'connections', label: 'Connections only' },
          ]}
          placeholder="Choose…"
          value={v.visibility}
          onChange={set('visibility')}
        />
      </section>

      {msg.text && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        {onBack ? (
          <Button variant="outline" size="lg" className="px-8" onClick={onBack}>
            Back
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" size="lg" loading={busy === 'save'}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
