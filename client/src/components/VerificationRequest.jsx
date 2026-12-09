import { useEffect, useState } from 'react';
import api, { errorMessage, fieldErrors } from '../lib/api';
import { Alert, Button, Modal, SelectInput, TextInput } from './ui';

const MANAGED_BY = [
  { value: 'self', label: 'Myself (bride/groom)' },
  { value: 'parent', label: 'Parent' },
  { value: 'sibling', label: 'Brother / Sister' },
  { value: 'relative', label: 'Relative' },
  { value: 'friend', label: 'Friend' },
];
const managedLabel = (v) => MANAGED_BY.find((o) => o.value === v)?.label || v;

/**
 * Owner-only: ask the team to verify the profile. For green (consent) the team must speak to the
 * bride/groom directly, so we collect their own number - it is only ever seen by the verification team.
 */
export function VerificationRequest({ stage }) {
  const [req, setReq] = useState(undefined);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ managedBy: 'self', candidateMobile: '', bestTime: '', message: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/profile/me').then((r) => setReq(r.data.profile?.verification?.request || null)).catch(() => setReq(null));
  }, []);
  if (req === undefined || stage === 'consent_verified') return null;

  const openForm = () => {
    if (req) setForm({ managedBy: req.managedBy || 'self', candidateMobile: req.candidateMobile || '', bestTime: req.bestTime || '', message: req.message || '' });
    setErrors({});
    setError('');
    setOpen(true);
  };
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setError('');
    try {
      const r = await api.post('/profile/me/verification-request', form);
      setReq(r.data.profile.verification.request);
      setOpen(false);
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="mt-3 rounded-xl bg-gold-50/70 p-3.5 ring-1 ring-gold-200">
      {req ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="text-maroon-900/75">
            ✓ Verification requested on {new Date(req.requestedAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}. Our team will call the bride/groom on {req.candidateMobile}
            {req.bestTime ? ` (${req.bestTime})` : ''}.
          </p>
          <button type="button" onClick={openForm} className="font-medium text-maroon-700 hover:underline">
            Edit details
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-maroon-900/75">
            <span className="font-semibold text-maroon-800">Get your profile verified.</span> Share the bride/groom's own number so our team can confirm their consent.
          </p>
          <Button onClick={openForm} className="shrink-0">
            Request verification
          </Button>
        </div>
      )}

      <Modal open={open} title="Request verification" onClose={() => setOpen(false)}>
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-maroon-900/65">
            We call to check the contact number, photos and details (🔵 blue), then speak to the bride/groom personally to confirm they want to marry (🟢 green). This number is only seen by our verification team.
          </p>
          <SelectInput label="Who manages this profile?" required value={form.managedBy} onChange={set('managedBy')} options={MANAGED_BY} placeholder="Select" error={errors.managedBy} />
          <TextInput
            label="Bride/groom's own mobile number"
            required
            inputMode="tel"
            value={form.candidateMobile}
            onChange={set('candidateMobile')}
            placeholder="98765 43210"
            hint={form.managedBy === 'self' ? 'Your own number.' : 'Not the parent/relative number - we need to speak to the bride/groom.'}
            error={errors.candidateMobile}
          />
          <TextInput label="Best time to call (optional)" value={form.bestTime} onChange={set('bestTime')} maxLength={60} placeholder="e.g. Weekdays after 7 pm" />
          <TextInput label="Anything we should know? (optional)" value={form.message} onChange={set('message')} maxLength={500} placeholder="e.g. Prefers Tamil, works night shift" />
          {error && !Object.keys(errors).length && <Alert tone="error">{error}</Alert>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              {req ? 'Update request' : 'Send request'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export { managedLabel };
