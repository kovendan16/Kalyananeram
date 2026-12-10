import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link, useNavigate } from 'react-router-dom';
import api, { errorMessage, fieldErrors } from '../lib/api';
import { useOptions } from '../context/OptionsContext';
import { AuthLayout } from '../components/Layout';
import { Alert, Button, Field, PasswordInput, SelectInput, TextInput, cx } from '../components/ui';
import { maxDobForAdult, toOptions } from '../lib/format';

const CREATED_BY_LABEL = {
  self: 'Myself',
  parent: 'My son / daughter',
  guardian: 'My ward (I am the guardian)',
  sibling: 'My brother / sister',
  relative: 'A relative',
  friend: 'A friend',
  other: 'Someone else',
};

export default function Register() {
  const { options: O } = useOptions();
  const navigate = useNavigate();
  const { applySession } = useAuth();
  const [v, setV] = useState({
    fullName: '', email: '', mobile: '', password: '', dob: '', gender: '', maritalStatus: '', religion: '', community: '',
    city: '', state: '', country: 'India', profileCreatedBy: 'self', physicalStatus: 'normal', acceptTerms: false,
  });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const bind = (name) => ({ name, value: v[name], onChange: (e) => setV((s) => ({ ...s, [name]: e.target.value })) });

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setError('');
    try {
      const { city, state, country, ...rest } = v;
      const { data } = await api.post('/auth/register', { ...rest, location: { city, state, country } });
      if (data.accessToken) {
        applySession(data); // email/mobile verification is switched off for now
        navigate('/profile/setup', { replace: true });
      } else {
        navigate('/verify', { state: data });
      }
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors({ ...fe, city: fe['location.city'], country: fe['location.country'] });
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthLayout wide title="Create your account" subtitle="Free to join. Your email and mobile number are never shown to other members.">
      <form onSubmit={submit} className="space-y-5" noValidate>
        <SelectInput
          label="This profile is for"
          required
          options={(O?.PROFILE_CREATED_BY || []).map((x) => ({ value: x, label: CREATED_BY_LABEL[x] || x }))}
          {...bind('profileCreatedBy')}
          error={errors.profileCreatedBy}
          placeholder="Choose…"
          hint={v.profileCreatedBy !== 'self' ? 'Fill in the details of the person looking to marry. You manage the account on their behalf.' : undefined}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="Full name" required autoComplete="name" {...bind('fullName')} error={errors.fullName} />
          <TextInput label="Date of birth" required type="date" max={maxDobForAdult(v.gender)} {...bind('dob')} error={errors.dob} hint={v.gender === 'male' ? 'Grooms must be 21 or older' : 'Must be 18 or older (21 for grooms)'} />
          <TextInput label="Email (optional)" type="email" autoComplete="email" {...bind('email')} error={errors.email} hint="No email? Leave it blank — you can log in with your mobile number." />
          <Field label="Mobile number" required error={errors.mobile}>
            {(a) => (
              <div className="flex">
                <span className="inline-flex items-center rounded-l-xl border border-r-0 border-maroon-900/15 bg-sand px-3 text-sm text-maroon-900/70">+91</span>
                <input className="input rounded-l-none" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="98765 43210" {...a} {...bind('mobile')} />
              </div>
            )}
          </Field>
          <PasswordInput required autoComplete="new-password" {...bind('password')} error={errors.password} hint="At least 8 characters with a letter and a number" />
          <fieldset>
            <legend className="mb-1.5 block text-sm font-medium text-maroon-900/80">
              Gender <span className="text-maroon-500">*</span>
            </legend>
            <div className="grid grid-cols-2 gap-2" role="radiogroup">
              {['female', 'male'].map((g) => (
                <label key={g} className={cx('flex cursor-pointer items-center justify-center rounded-xl border px-3 py-2.5 text-[15px] transition', v.gender === g ? 'border-maroon-600 bg-maroon-50 font-medium text-maroon-800' : 'border-maroon-900/15 bg-white')}>
                  <input type="radio" name="gender" value={g} checked={v.gender === g} onChange={() => setV((s) => ({ ...s, gender: g }))} className="sr-only" />
                  {g === 'female' ? 'Female (Bride)' : 'Male (Groom)'}
                </label>
              ))}
            </div>
            {errors.gender && <p className="mt-1 text-[13px] text-red-600">Please choose</p>}
          </fieldset>
          <SelectInput label="Marital status" required options={toOptions(O?.MARITAL_STATUSES)} {...bind('maritalStatus')} error={errors.maritalStatus} />
          <SelectInput label="Physical status" required options={toOptions(O?.PHYSICAL_STATUSES)} {...bind('physicalStatus')} error={errors.physicalStatus} placeholder="Choose…" />
          <SelectInput label="Religion" options={toOptions(O?.RELIGIONS)} {...bind('religion')} error={errors.religion} hint="Optional" placeholder="Prefer not to say" />
          <TextInput label="Community" {...bind('community')} error={errors.community} hint="Optional" />
          <TextInput label="City" required autoComplete="address-level2" {...bind('city')} error={errors.city} />
          <div className="grid grid-cols-2 gap-3">
            <TextInput label="State" autoComplete="address-level1" {...bind('state')} error={errors.state} />
            <TextInput label="Country" required autoComplete="country-name" {...bind('country')} error={errors.country} />
          </div>
        </div>

        <label className="flex items-start gap-3 text-sm text-maroon-900/75">
          <input type="checkbox" className="mt-0.5 size-4 accent-maroon-600" checked={v.acceptTerms} onChange={(e) => setV((s) => ({ ...s, acceptTerms: e.target.checked }))} />
          <span>
            I confirm the details are true, the person has reached the legal age of marriage (21 for men, 18 for women) and is looking to marry, and I agree to the{' '}
            <a href="/terms" target="_blank" rel="noopener" className="font-medium text-maroon-700 underline">Terms of Use</a> and{' '}
            <a href="/privacy" target="_blank" rel="noopener" className="font-medium text-maroon-700 underline">Privacy Policy</a>, including processing of my data to provide matchmaking. Please also read our{' '}
            <a href="/disclaimer" target="_blank" rel="noopener" className="font-medium text-maroon-700 underline">Disclaimer</a>.
            {errors.acceptTerms && <span className="block text-red-600">{errors.acceptTerms}</span>}
          </span>
        </label>

        {error && <Alert>{error}</Alert>}
        <Button type="submit" size="lg" loading={saving} className="w-full">
          Create account
        </Button>
        <p className="text-center text-sm text-maroon-900/60">
          Already registered?{' '}
          <Link to="/login" className="font-medium text-maroon-700 underline-offset-2 hover:underline">
            Log in
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
