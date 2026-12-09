import { useRef, useState } from 'react';
import api, { errorMessage, fieldErrors } from '../lib/api';
import { useOptions } from '../context/OptionsContext';
import { CRITERIA_LABEL, ageOptions, heightOptions, label, minIncomeOptions, toOptions } from '../lib/format';
import { Alert, Button, ChipSelect, SelectInput, TagInput, TextArea, TextInput, cx } from './ui';

/** Small controlled-form helper. Strips empty strings so optional fields clear cleanly. */
function useForm(initial) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const bind = (name, { number = false } = {}) => ({
    name,
    value: values[name] ?? '',
    onChange: (e) => setValues((v) => ({ ...v, [name]: number && e.target.value !== '' ? Number(e.target.value) : e.target.value })),
  });
  const set = (name, value) => setValues((v) => ({ ...v, [name]: value }));
  const submit = async (fn) => {
    setSaving(true);
    setErrors({});
    setError('');
    try {
      return await fn(values);
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
      return null;
    } finally {
      setSaving(false);
    }
  };
  return { values, set, bind, errors, error, saving, submit };
}

const clean = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== '' && v !== null && v !== undefined));

function FormActions({ saving, submitLabel, onBack, error }) {
  return (
    <div className="space-y-3 pt-2">
      {error && <Alert>{error}</Alert>}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        {onBack ? (
          <Button variant="outline" size="lg" className="px-8" onClick={onBack}>
            Back
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" loading={saving} size="lg" className="px-8">
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <section className="space-y-4">
      <h3 className="border-b border-gold-200 pb-1 font-serif text-xl font-semibold text-maroon-700">{title}</h3>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

// ---------------- Personal ----------------
export function PersonalForm({ profile, onSaved, onBack, submitLabel = 'Save & continue' }) {
  const { options: O } = useOptions();
  const f = useForm({
    displayName: profile.displayName || '',
    heightCm: profile.heightCm || '',
    maritalStatus: profile.maritalStatus || '',
    motherTongue: profile.motherTongue || '',
    religion: profile.religion || '',
    community: profile.community || '',
    subCommunity: profile.subCommunity || '',
    diet: profile.diet || '',
    educationLevel: profile.educationLevel || '',
    educationDetail: profile.educationDetail || '',
    occupationSector: profile.occupationSector || '',
    occupation: profile.occupation || '',
    monthlyIncome: profile.monthlyIncome || 'prefer_not_to_say',
    smoking: profile.smoking || '',
    drinking: profile.drinking || '',
    physicalStatus: profile.physicalStatus || 'normal',
    disabilityDetails: profile.disabilityDetails || '',
    birthPlace: profile.birthPlace || '',
    city: profile.city || '',
    state: profile.state || '',
    country: profile.country || 'India',
    about: profile.about || '',
  });
  const e = f.errors;
  const onSubmit = (ev) => {
    ev.preventDefault();
    f.submit(async (v) => {
      const body = clean({ ...v, disabilityDetails: v.physicalStatus === 'physically_challenged' ? v.disabilityDetails : '' });
      const { data } = await api.put('/profile/me/personal', body);
      onSaved?.(data);
    });
  };

  return (
    <form onSubmit={onSubmit} className="space-y-8" noValidate>
      <Section title="Basic details">
        <TextInput label="Profile name" required {...f.bind('displayName')} error={e.displayName} hint="Shown to other members" />
        <div className="grid grid-cols-2 gap-3">
          <TextInput label="Date of birth" value={new Date(profile.dob).toLocaleDateString('en-IN', { timeZone: 'UTC' })} disabled hint={`Age ${profile.age}`} />
          <TextInput label="Gender" value={label(profile.gender)} disabled hint="Contact support to correct" />
        </div>
        <SelectInput label="Height" required options={heightOptions()} {...f.bind('heightCm', { number: true })} error={e.heightCm} />
        <SelectInput label="Marital status" required options={toOptions(O.MARITAL_STATUSES)} {...f.bind('maritalStatus')} error={e.maritalStatus} />
        <SelectInput label="Mother tongue" required options={toOptions(O.MOTHER_TONGUES)} {...f.bind('motherTongue')} error={e.motherTongue} />
        <SelectInput label="Physical status" required options={toOptions(O.PHYSICAL_STATUSES)} {...f.bind('physicalStatus')} error={e.physicalStatus} />
        {f.values.physicalStatus === 'physically_challenged' && (
          <TextInput label="Details (optional)" {...f.bind('disabilityDetails')} error={e.disabilityDetails} maxLength={300} hint="Share only what you're comfortable with" />
        )}
      </Section>

      <Section title="Lifestyle">
        <SelectInput label="Diet" options={toOptions(O.DIET)} {...f.bind('diet')} error={e.diet} />
        <SelectInput label="Smoking" options={toOptions(O.HABIT_OPTIONS)} {...f.bind('smoking')} error={e.smoking} />
        <SelectInput label="Drinking" options={toOptions(O.HABIT_OPTIONS)} {...f.bind('drinking')} error={e.drinking} />
      </Section>

      <Section title="Religion & community">
        <SelectInput label="Religion" required options={toOptions(O.RELIGIONS)} {...f.bind('religion')} error={e.religion} />
        <TextInput label="Community" {...f.bind('community')} error={e.community} hint="Optional" />
        <TextInput label="Sub-community" {...f.bind('subCommunity')} error={e.subCommunity} hint="Optional" />
      </Section>

      <Section title="Education & career">
        <SelectInput label="Highest education" required options={toOptions(O.EDUCATION_LEVELS)} {...f.bind('educationLevel')} error={e.educationLevel} />
        <TextInput label="Degree / institution" {...f.bind('educationDetail')} error={e.educationDetail} placeholder="e.g. B.E., Anna University" />
        <SelectInput label="Profession sector" required options={toOptions(O.OCCUPATION_SECTORS)} {...f.bind('occupationSector')} error={e.occupationSector} />
        <TextInput label="Occupation" required {...f.bind('occupation')} error={e.occupation} placeholder="e.g. Software Engineer" />
        <SelectInput
          label="Monthly income"
          options={toOptions(O.MONTHLY_INCOME_RANGES.filter((r) => r !== 'prefer_not_to_say'))}
          {...f.bind('monthlyIncome')}
          onChange={(ev) => f.set('monthlyIncome', ev.target.value || 'prefer_not_to_say')}
          value={f.values.monthlyIncome === 'prefer_not_to_say' ? '' : f.values.monthlyIncome}
          error={e.monthlyIncome}
          hint="Optional · take-home, per month"
          placeholder="Prefer not to say"
        />
      </Section>

      <Section title="Currently living in">
        <TextInput label="City" required {...f.bind('city')} error={e.city} />
        <TextInput label="State" {...f.bind('state')} error={e.state} />
        <TextInput label="Country" required {...f.bind('country')} error={e.country} />
        <TextInput label="Place of birth" {...f.bind('birthPlace')} error={e.birthPlace} placeholder="e.g. Madurai, Tamil Nadu" hint="Optional · used for horoscope matching" />
      </Section>

      <TextArea label="About" {...f.bind('about')} error={e.about} maxLength={1500} placeholder="A few lines about yourself, your values and what you're looking for." hint={`${f.values.about.length}/1500 · Please don't include phone numbers or email addresses.`} />

      <FormActions saving={f.saving} submitLabel={submitLabel} onBack={onBack} error={f.error} />
    </form>
  );
}

// ---------------- Family ----------------
const SIBLING_RELATIONS = [
  { value: 'brother', label: 'Brother' },
  { value: 'sister', label: 'Sister' },
];
const SIBLING_STATUSES = [
  { value: 'working', label: 'Working' },
  { value: 'married', label: 'Married' },
  { value: 'studying', label: 'Studying' },
];
const blankSibling = () => ({ relation: '', name: '', age: '', status: '' });

/** Rebuilds a sibling list from the older brothers/sisters counts so existing profiles aren't blank. */
function initialSiblings(fam) {
  if (Array.isArray(fam.siblings) && fam.siblings.length) return fam.siblings.map((x) => ({ ...blankSibling(), ...x, age: x.age ?? '' }));
  const list = [];
  const add = (relation, n = 0, married = 0) => {
    for (let i = 0; i < n; i += 1) list.push({ ...blankSibling(), relation, status: i < married ? 'married' : '' });
  };
  add('brother', fam.brothers, fam.brothersMarried);
  add('sister', fam.sisters, fam.sistersMarried);
  return list;
}

function SiblingRow({ index, value, onChange, onRemove, errors }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  const err = (k) => errors[`siblings.${index}.${k}`];
  return (
    <div className="rounded-xl border border-gold-200 bg-gold-50/40 p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-semibold text-maroon-700">Sibling {index + 1}</p>
        <button type="button" onClick={onRemove} className="text-xs font-medium text-red-700 hover:underline">
          Remove
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <SelectInput label="Brother / sister" required options={SIBLING_RELATIONS} value={value.relation} onChange={set('relation')} error={err('relation')} />
        <TextInput label="Name" value={value.name} onChange={set('name')} maxLength={60} error={err('name')} />
        <TextInput label="Age" type="number" min={0} max={99} value={value.age} onChange={set('age')} error={err('age')} />
        <SelectInput label="Status" options={SIBLING_STATUSES} placeholder="—" value={value.status} onChange={set('status')} error={err('status')} />
      </div>
    </div>
  );
}

export function FamilyForm({ profile, onSaved, onBack, submitLabel = 'Save & continue' }) {
  const { options: O } = useOptions();
  const fam = profile.family || {};
  const existing = initialSiblings(fam);
  const f = useForm({
    fatherName: fam.fatherName || '',
    motherName: fam.motherName || '',
    fatherOccupation: fam.fatherOccupation || '',
    motherOccupation: fam.motherOccupation || '',
    hasSiblings: fam.hasSiblings === true || existing.length ? 'yes' : fam.hasSiblings === false || fam.brothers === 0 ? 'no' : '',
    siblings: existing,
    familyType: fam.familyType || '',
    familyStatus: fam.familyStatus || '',
    familyLocation: fam.familyLocation || '',
    aboutFamily: fam.aboutFamily || '',
  });
  const [localError, setLocalError] = useState('');
  const e = f.errors;
  const sibs = f.values.siblings;
  const setSib = (i, v) => f.set('siblings', sibs.map((x, j) => (j === i ? v : x)));
  const onHasSiblings = (ev) => {
    const v = ev.target.value;
    f.set('hasSiblings', v);
    if (v === 'yes' && !sibs.length) f.set('siblings', [blankSibling()]);
  };
  const onSubmit = (ev) => {
    ev.preventDefault();
    setLocalError('');
    const { hasSiblings, siblings, ...rest } = f.values;
    const body = clean(rest);
    if (hasSiblings === 'no') {
      body.hasSiblings = false;
      body.siblings = [];
    } else if (hasSiblings === 'yes') {
      const list = siblings.filter((x) => x.relation || x.name || x.age !== '' || x.status);
      if (list.some((x) => !x.relation)) {
        setLocalError('Please choose brother or sister for each sibling.');
        return;
      }
      body.hasSiblings = list.length > 0;
      body.siblings = list.map((x) => clean({ ...x, age: x.age === '' ? '' : Number(x.age) }));
    }
    f.submit(async () => {
      const { data } = await api.put('/profile/me/family', body);
      onSaved?.(data);
    });
  };
  return (
    <form onSubmit={onSubmit} className="space-y-8" noValidate>
      <Section title="Parents">
        <TextInput label="Father's name" {...f.bind('fatherName')} error={e.fatherName} maxLength={80} hint="Optional" />
        <TextInput label="Mother's name" {...f.bind('motherName')} error={e.motherName} maxLength={80} hint="Optional" />
        <TextInput label="Father's occupation" {...f.bind('fatherOccupation')} error={e.fatherOccupation} hint="Optional" />
        <TextInput label="Mother's occupation" {...f.bind('motherOccupation')} error={e.motherOccupation} hint="Optional" />
      </Section>
      <section className="space-y-4">
        <h3 className="border-b border-gold-200 pb-1 font-serif text-xl font-semibold text-maroon-700">Siblings</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput
            label="Do you have siblings?"
            options={[
              { value: 'yes', label: 'Yes' },
              { value: 'no', label: 'No' },
            ]}
            placeholder="—"
            value={f.values.hasSiblings}
            onChange={onHasSiblings}
          />
        </div>
        {f.values.hasSiblings === 'yes' && (
          <div className="space-y-3">
            <p className="text-sm text-maroon-900/60">Number of siblings: <strong className="text-ink">{sibs.length}</strong></p>
            {sibs.map((x, i) => (
              <SiblingRow key={i} index={i} value={x} errors={e} onChange={(v) => setSib(i, v)} onRemove={() => f.set('siblings', sibs.filter((_, j) => j !== i))} />
            ))}
            {sibs.length < 15 && (
              <Button variant="ghost" onClick={() => f.set('siblings', [...sibs, blankSibling()])}>
                + Add sibling
              </Button>
            )}
          </div>
        )}
      </section>
      <Section title="Family background">
        <SelectInput label="Family type" required options={toOptions(O.FAMILY_TYPES)} {...f.bind('familyType')} error={e.familyType} />
        <SelectInput label="Family status" options={toOptions(O.FAMILY_STATUSES)} {...f.bind('familyStatus')} error={e.familyStatus} />
        <TextInput label="Family location" {...f.bind('familyLocation')} error={e.familyLocation} placeholder="e.g. Madurai, Tamil Nadu" />
      </Section>
      <TextArea label="About family" {...f.bind('aboutFamily')} error={e.aboutFamily} maxLength={1000} placeholder="Values, traditions, what your family is like." />
      <FormActions saving={f.saving} submitLabel={submitLabel} onBack={onBack} error={localError || f.error} />
    </form>
  );
}

// ---------------- Partner preferences ----------------

/** "Must have" switch: a must-have excludes non-matching profiles; otherwise the preference only affects ranking. */
function MustHave({ criterion, f, enabled = true }) {
  const on = f.values.mandatory.includes(criterion);
  const toggle = () => f.set('mandatory', on ? f.values.mandatory.filter((c) => c !== criterion) : [...f.values.mandatory, criterion]);
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={!enabled && !on}
      onClick={toggle}
      title={enabled ? 'Must-have: only show profiles that meet this' : 'Choose a preference first'}
      className={cx(
        'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition disabled:cursor-not-allowed disabled:opacity-40',
        on ? 'bg-maroon-600 text-white ring-maroon-600' : 'bg-white text-maroon-900/60 ring-maroon-900/15 hover:ring-gold-400'
      )}
    >
      <span aria-hidden="true">{on ? '★' : '☆'}</span> Must-have
    </button>
  );
}

function PrefBlock({ title, action, hint, children }) {
  return (
    <fieldset className="space-y-2 rounded-2xl border border-maroon-900/8 p-4">
      <div className="flex items-center justify-between gap-3">
        <legend className="text-sm font-semibold text-maroon-900/85">{title}</legend>
        {action}
      </div>
      {children}
      {hint && <p className="text-[13px] text-maroon-900/50">{hint}</p>}
    </fieldset>
  );
}

const anyHint = (list) => (list.length ? `${list.length} selected` : 'Any — open to all');

export function PreferencesForm({ preferences, profile, onSaved, onBack, submitLabel = 'Save & continue' }) {
  const { options: O } = useOptions();
  const p = preferences || {};
  const defaultAge = profile?.age ? (profile.gender === 'female' ? [profile.age, profile.age + 6] : [Math.max(18, profile.age - 6), profile.age]) : [21, 35];
  const f = useForm({
    ageMin: p.ageMin ?? defaultAge[0],
    ageMax: p.ageMax ?? defaultAge[1],
    heightMinCm: p.heightMinCm ?? '',
    heightMaxCm: p.heightMaxCm ?? '',
    maritalStatuses: p.maritalStatuses || [],
    religions: p.religions || (profile?.religion ? [profile.religion] : []),
    communities: p.communities || [],
    motherTongues: p.motherTongues || [],
    educationLevels: p.educationLevels || [],
    occupationSectors: p.occupationSectors || [],
    diets: p.diets || [],
    physicalStatuses: p.physicalStatuses || [],
    smoking: p.smoking || [],
    drinking: p.drinking || [],
    minMonthlyIncome: p.minMonthlyIncome || '',
    countries: p.countries || [],
    states: p.states || [],
    cities: p.cities || [],
    mandatory: p.mandatory || [],
    otherPreferences: p.otherPreferences || '',
  });
  const v = f.values;
  const e = f.errors;
  const onSubmit = (ev) => {
    ev.preventDefault();
    f.submit(async (vals) => {
      const body = {
        ...vals,
        heightMinCm: vals.heightMinCm || null,
        heightMaxCm: vals.heightMaxCm || null,
        minMonthlyIncome: vals.minMonthlyIncome || null,
        otherPreferences: vals.otherPreferences || undefined,
      };
      const { data } = await api.put('/profile/me/preferences', body);
      onSaved?.(data);
    });
  };
  const chips = (key, criterion, title, list) => (
    <PrefBlock title={title} action={<MustHave criterion={criterion} f={f} enabled={v[key].length > 0} />} hint={anyHint(v[key])}>
      <ChipSelect label={title} hideLabel options={toOptions(list)} value={v[key]} onChange={(x) => f.set(key, x)} hint="" />
    </PrefBlock>
  );

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      <Alert tone="info">
        Mark a preference as <strong>★ Must-have</strong> to see only profiles that meet it. Everything else is a nice-to-have: it ranks better matches higher
        without hiding anyone.
      </Alert>

      <div className="grid gap-4 sm:grid-cols-2">
        <PrefBlock title="Age" action={<MustHave criterion="age" f={f} />}>
          <div className="grid grid-cols-2 gap-3">
            <SelectInput aria-label="Minimum age" options={ageOptions()} {...f.bind('ageMin', { number: true })} error={e.ageMin} />
            <SelectInput aria-label="Maximum age" options={ageOptions()} {...f.bind('ageMax', { number: true })} error={e.ageMax} />
          </div>
        </PrefBlock>
        <PrefBlock title="Height" action={<MustHave criterion="height" f={f} enabled={Boolean(v.heightMinCm || v.heightMaxCm)} />}>
          <div className="grid grid-cols-2 gap-3">
            <SelectInput aria-label="Minimum height" options={heightOptions()} placeholder="Any" {...f.bind('heightMinCm', { number: true })} error={e.heightMinCm} />
            <SelectInput aria-label="Maximum height" options={heightOptions()} placeholder="Any" {...f.bind('heightMaxCm', { number: true })} error={e.heightMaxCm} />
          </div>
        </PrefBlock>
      </div>

      {chips('maritalStatuses', 'maritalStatus', 'Marital status', O.MARITAL_STATUSES)}
      {chips('religions', 'religion', 'Religion', O.RELIGIONS)}
      <PrefBlock title="Community" action={<MustHave criterion="community" f={f} enabled={v.communities.length > 0} />}>
        <TagInput label="Communities" hideLabel value={v.communities} onChange={(x) => f.set('communities', x)} placeholder="e.g. Mudaliar — press Enter to add" />
      </PrefBlock>
      {chips('motherTongues', 'motherTongue', 'Mother tongue', O.MOTHER_TONGUES)}
      {chips('educationLevels', 'education', 'Education', O.EDUCATION_LEVELS)}
      {chips('occupationSectors', 'occupation', 'Profession', O.OCCUPATION_SECTORS)}
      {chips('physicalStatuses', 'physicalStatus', 'Physical status', O.PHYSICAL_STATUSES)}

      <PrefBlock title="Expected monthly income" action={<MustHave criterion="income" f={f} enabled={Boolean(v.minMonthlyIncome)} />} hint="Profiles that chose “prefer not to say” don't pass an income must-have.">
        <SelectInput aria-label="Minimum monthly income" options={minIncomeOptions()} placeholder="Any income" {...f.bind('minMonthlyIncome')} error={e.minMonthlyIncome} />
      </PrefBlock>

      <div className="grid gap-4 lg:grid-cols-3">
        {chips('diets', 'diet', 'Diet', O.DIET)}
        {chips('smoking', 'smoking', 'Smoking', O.HABIT_OPTIONS)}
        {chips('drinking', 'drinking', 'Drinking', O.HABIT_OPTIONS)}
      </div>

      <PrefBlock title="Location" action={<MustHave criterion="location" f={f} enabled={v.countries.length + v.states.length + v.cities.length > 0} />}>
        <div className="grid gap-4 sm:grid-cols-3">
          <TagInput label="Countries" value={v.countries} onChange={(x) => f.set('countries', x)} placeholder="e.g. India" hint=" " />
          <TagInput label="States" value={v.states} onChange={(x) => f.set('states', x)} placeholder="e.g. Tamil Nadu" hint=" " />
          <TagInput label="Cities" value={v.cities} onChange={(x) => f.set('cities', x)} placeholder="e.g. Chennai" hint=" " />
        </div>
      </PrefBlock>

      <TextArea label="Anything else?" {...f.bind('otherPreferences')} error={e.otherPreferences} maxLength={1000} placeholder="Other qualities you're looking for in a partner." />

      {v.mandatory.length > 0 && (
        <p className="text-sm text-maroon-900/65">
          <strong className="text-maroon-800">Must-haves:</strong> {v.mandatory.map((c) => CRITERIA_LABEL[c]).join(', ')}
        </p>
      )}
      <FormActions saving={f.saving} submitLabel={submitLabel} onBack={onBack} error={f.error} />
    </form>
  );
}

// ---------------- Photos ----------------
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Visibility wording depends on who owns the photos: a groom's photos are seen by women, a bride's by men. */
const audience = (gender) =>
  gender === 'male' ? { short: 'Visible to all brides', who: 'brides', not: 'Other grooms' } : { short: 'Visible to all grooms', who: 'grooms', not: 'Other brides' };

/** The three photo visibility choices, worded for the owner. */
const visibilityHint = (v, aud) =>
  v === 'members'
    ? `Every logged-in ${aud.who.slice(0, -1)} can see it. ${aud.not} can't.`
    : v === 'shortlisted'
      ? `Only ${aud.who} whose profiles you've saved (♡) can see it.`
      : 'Only people you accept an interest with.';

export function PhotoManager({ photos: initial, onChange, gender }) {
  const aud = audience(gender);
  const [photos, setPhotos] = useState(initial || []);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const [visibility, setVisibility] = useState('members');
  const uploadRef = useRef(null);
  const replaceRef = useRef(null);
  const replaceTarget = useRef(null);

  const apply = (data) => {
    setPhotos(data.photos);
    onChange?.(data.photos);
  };
  const run = async (key, fn) => {
    setBusy(key);
    setError('');
    try {
      apply(await fn());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };
  const checkFile = (file) => {
    if (!file) return false;
    if (!TYPES.includes(file.type)) return setError('Please choose a JPEG, PNG or WebP photo.'), false;
    if (file.size > MAX_BYTES) return setError('Photo must be 5 MB or smaller.'), false;
    return true;
  };
  const upload = (file) => {
    if (!checkFile(file)) return;
    const fd = new FormData();
    fd.append('photo', file);
    fd.append('visibility', visibility);
    run('upload', async () => (await api.post('/photos', fd)).data);
  };
  const replace = (file) => {
    const id = replaceTarget.current;
    if (!checkFile(file) || !id) return;
    const fd = new FormData();
    fd.append('photo', file);
    run(id, async () => (await api.put(`/photos/${id}/file`, fd)).data);
  };

  return (
    <div className="space-y-5">
      <Alert tone="info">
        Photos are re-processed on upload and all hidden data (including GPS location) is removed. Choose who can see each photo. Uploading a photo does
        <strong> not</strong> verify your identity — that's done separately in the Verification centre.
      </Alert>
      {error && <Alert>{error}</Alert>}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {photos.map((p) => (
          <figure key={p.id} className={cx('card overflow-hidden', p.isPrimary && 'ring-2 ring-gold-400')}>
            <div className="relative aspect-[4/5] bg-sand">
              <img src={p.url} alt="Your profile photo" className="h-full w-full object-cover" />
              {p.isPrimary && <span className="absolute top-2 left-2 rounded-full bg-gold-400 px-2 py-0.5 text-xs font-semibold text-maroon-900">Primary</span>}
              {busy === p.id && <div className="absolute inset-0 grid place-items-center bg-white/60 text-sm">Working…</div>}
            </div>
            <figcaption className="space-y-2 p-3">
              <select
                aria-label="Who can see this photo"
                className="input py-1.5 text-sm"
                value={p.visibility}
                disabled={!!busy}
                onChange={(e) => run(p.id, async () => (await api.patch(`/photos/${p.id}`, { visibility: e.target.value })).data)}
              >
                <option value="members">{aud.short}</option>
                <option value="shortlisted">Saved profiles only</option>
                <option value="connections">Connections only</option>
              </select>
              <div className="flex flex-wrap gap-1">
                {!p.isPrimary && (
                  <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => run(p.id, async () => (await api.patch(`/photos/${p.id}`, { isPrimary: true })).data)}>
                    Make primary
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!!busy}
                  onClick={() => {
                    replaceTarget.current = p.id;
                    replaceRef.current?.click();
                  }}
                >
                  Replace
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-red-700 hover:bg-red-50"
                  disabled={!!busy}
                  onClick={() => window.confirm('Delete this photo?') && run(p.id, async () => (await api.delete(`/photos/${p.id}`)).data)}
                >
                  Delete
                </Button>
              </div>
            </figcaption>
          </figure>
        ))}

        {photos.length < 5 && (
          <div className="card flex aspect-[4/5] flex-col items-center justify-center gap-3 border-2 border-dashed border-gold-300 bg-gold-50/40 p-4 text-center shadow-none">
            <svg viewBox="0 0 24 24" className="size-9 text-gold-500" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M12 5v14M5 12h14" strokeLinecap="round" />
            </svg>
            <label className="w-full text-left">
              <span className="mb-1 block text-xs font-medium text-maroon-900/60">Who can see it</span>
              <select aria-label="Who can see this photo" className="input w-full py-1.5 pr-8 text-sm" value={visibility} onChange={(e) => setVisibility(e.target.value)}>
                <option value="members">{aud.short}</option>
                <option value="shortlisted">Saved profiles only</option>
                <option value="connections">Connections only</option>
              </select>
            </label>
            <p className="text-[11px] leading-snug text-maroon-900/50">
              {visibilityHint(visibility, aud)}
            </p>
            <Button size="sm" loading={busy === 'upload'} onClick={() => uploadRef.current?.click()}>
              Add photo
            </Button>
            <p className="text-xs text-maroon-900/50">JPEG, PNG, WebP · max 5 MB · {photos.length}/5</p>
          </div>
        )}
      </div>

      <input ref={uploadRef} type="file" accept={TYPES.join(',')} className="hidden" onChange={(e) => (upload(e.target.files?.[0]), (e.target.value = ''))} />
      <input ref={replaceRef} type="file" accept={TYPES.join(',')} className="hidden" onChange={(e) => (replace(e.target.files?.[0]), (e.target.value = ''))} />
    </div>
  );
}
