import { useState } from 'react';
import { Link } from 'react-router-dom';
import adminApi from '../../lib/adminApi';
import { errorMessage, fieldErrors } from '../../lib/api';
import { useOptions } from '../../context/OptionsContext';
import { maxDobForAdult, toOptions } from '../../lib/format';
import { Alert, Button, Field, Modal, SelectInput, TextInput, cx } from '../ui';

const CREATED_BY = { self: 'The member themself', parent: 'Parent', guardian: 'Guardian', sibling: 'Sibling', relative: 'Relative', friend: 'Friend', other: 'Other' };

/** Assisted registration: staff create a member account and hand over a one-time temporary password. */
export function AddMemberModal({ onClose, onCreated }) {
  const { options: O } = useOptions();
  const [v, setV] = useState({
    fullName: '', email: '', mobile: '', dob: '', gender: '', maritalStatus: '', physicalStatus: 'normal',
    religion: '', community: '', city: '', state: '', country: 'India', profileCreatedBy: 'parent', password: '',
  });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [copied, setCopied] = useState(false);
  const bind = (k) => ({ value: v[k], onChange: (e) => setV((s) => ({ ...s, [k]: e.target.value })), error: errors[k] });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setError('');
    try {
      const { city, state, country, ...rest } = v;
      const { data } = await adminApi.post('/users', { ...rest, location: { city, state, country } });
      setDone(data);
      onCreated?.();
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors({ ...fe, city: fe['location.city'], country: fe['location.country'] });
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Modal open title="Member account created" onClose={onClose}>
        <div className="space-y-4">
          <Alert tone="success" title={`${done.user.fullName} · ${done.profileCode}`}>
            Share the temporary password through a trusted channel. It's shown only once.
          </Alert>
          <div className="flex items-center gap-2">
            <code className="flex-1 rounded-xl bg-sand px-4 py-3 text-center font-mono text-lg tracking-wider text-maroon-900 select-all">{done.temporaryPassword}</code>
            <Button
              variant="outline"
              onClick={async () => {
                await navigator.clipboard?.writeText(done.temporaryPassword);
                setCopied(true);
              }}
            >
              {copied ? 'Copied ✓' : 'Copy'}
            </Button>
          </div>
          <p className="text-sm text-maroon-900/65">
            They log in with their email or mobile and this password, then choose their own and complete the profile (about, family, preferences, photos).
          </p>
          <div className="flex justify-end gap-2">
            <Link to={`/admin/users/${done.user.id}`} className="rounded-xl px-4 py-2.5 text-sm font-medium text-maroon-700 hover:bg-maroon-50" onClick={onClose}>
              Open member
            </Link>
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open title="Add a member" onClose={onClose}>
      <form onSubmit={submit} className="max-h-[70vh] space-y-4 overflow-y-auto pr-1" noValidate>
        <p className="text-sm text-maroon-900/65">For families registering in person or members who need help. Email and mobile will show as not verified.</p>
        <SelectInput label="Registered by" required options={Object.entries(CREATED_BY).map(([value, label]) => ({ value, label }))} {...bind('profileCreatedBy')} />
        <TextInput label="Full name" required {...bind('fullName')} />
        <div className="grid grid-cols-2 gap-3">
          <TextInput label="Date of birth" type="date" required max={maxDobForAdult(v.gender)} {...bind('dob')} />
          <fieldset>
            <legend className="mb-1.5 block text-sm font-medium text-maroon-900/80">
              Gender <span className="text-maroon-500">*</span>
            </legend>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                ['female', 'Bride'],
                ['male', 'Groom'],
              ].map(([g, l]) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={v.gender === g}
                  onClick={() => setV((s) => ({ ...s, gender: g }))}
                  className={cx('rounded-xl border px-2 py-2.5 text-sm', v.gender === g ? 'border-maroon-600 bg-maroon-50 font-medium text-maroon-800' : 'border-maroon-900/15')}
                >
                  {l}
                </button>
              ))}
            </div>
            {errors.gender && <p className="mt-1 text-[13px] text-red-600">Please choose</p>}
          </fieldset>
        </div>
        <TextInput label="Email (optional)" type="email" autoComplete="off" {...bind('email')} hint="Leave blank if the member has no email." />
        <Field label="Mobile number" required error={errors.mobile}>
          {(a) => (
            <div className="flex">
              <span className="inline-flex items-center rounded-l-xl border border-r-0 border-maroon-900/15 bg-sand px-3 text-sm text-maroon-900/70">+91</span>
              <input className="input rounded-l-none" type="tel" inputMode="tel" {...a} value={v.mobile} onChange={(e) => setV((s) => ({ ...s, mobile: e.target.value }))} />
            </div>
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <SelectInput label="Marital status" required options={toOptions(O?.MARITAL_STATUSES)} {...bind('maritalStatus')} />
          <SelectInput label="Physical status" required options={toOptions(O?.PHYSICAL_STATUSES)} {...bind('physicalStatus')} />
          <SelectInput label="Religion" options={toOptions(O?.RELIGIONS)} placeholder="Prefer not to say" {...bind('religion')} />
          <TextInput label="Community" {...bind('community')} />
          <TextInput label="City" required {...bind('city')} />
          <TextInput label="State" {...bind('state')} />
        </div>
        <TextInput label="Country" required {...bind('country')} />
        <TextInput label="Password (optional)" autoComplete="off" hint="Leave empty to generate a temporary password" {...bind('password')} />
        {error && <Alert>{error}</Alert>}
        <div className="sticky bottom-0 flex justify-end gap-2 bg-white pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Create account
          </Button>
        </div>
      </form>
    </Modal>
  );
}
