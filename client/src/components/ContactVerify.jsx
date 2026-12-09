import { useEffect, useState } from 'react';
import api, { errorMessage, fieldErrors } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Alert, Button, Modal, PasswordInput, TextInput } from './ui';

/** Change mobile/email: current password, then a code to the NEW contact. Old one stays until confirmed. */
function ChangeContactModal({ channel, current, onClose, onDone }) {
  const isEmail = channel === 'email';
  const [value, setValue] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(null); // { masked, devOtp }
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn) => {
    setBusy(true);
    setError('');
    setErrors({});
    try {
      await fn();
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const send = (e) => {
    e.preventDefault();
    run(async () => {
      const { data } = await api.post('/account/contact/change', { channel, value, password });
      setSent({ masked: data.masked, devOtp: data.devOtp });
    });
  };
  const confirm = (e) => {
    e.preventDefault();
    run(async () => {
      await api.post('/account/contact/confirm', { channel, code });
      onDone(`${isEmail ? 'Email' : 'Mobile number'} updated and verified.`);
    });
  };
  const removeEmail = () =>
    run(async () => {
      await api.post('/account/contact/remove-email', { password });
      onDone('Email removed.');
    });

  return (
    <Modal open title={current ? `Change ${isEmail ? 'email' : 'mobile number'}` : 'Add email'} onClose={onClose}>
      {!sent ? (
        <form onSubmit={send} className="space-y-4">
          {current && <p className="text-sm text-maroon-900/60">Current: <strong>{current}</strong>. It stays active until you confirm the new one.</p>}
          <TextInput label={isEmail ? 'New email' : 'New mobile number'} type={isEmail ? 'email' : 'tel'} inputMode={isEmail ? 'email' : 'tel'} required value={value} onChange={(e) => setValue(e.target.value)} placeholder={isEmail ? 'you@example.com' : '98765 43210'} error={errors.value} />
          <PasswordInput label="Your current password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" error={errors.password} />
          {error && !Object.keys(errors).length && <Alert>{error}</Alert>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {isEmail && current ? (
              <button type="button" onClick={removeEmail} disabled={!password || busy} className="text-sm font-medium text-red-700 hover:underline disabled:text-maroon-900/30" title="Enter your password first">
                Remove email
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" loading={busy} disabled={!value || !password}>
                Send code
              </Button>
            </div>
          </div>
        </form>
      ) : (
        <form onSubmit={confirm} className="space-y-4">
          <p className="text-sm text-maroon-900/65">Enter the 6-digit code we sent to <strong>{sent.masked}</strong>.</p>
          <input className="input text-center font-mono text-lg tracking-[.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-label="Verification code" placeholder="••••••" autoFocus />
          {sent.devOtp && (
            <p className="rounded-lg bg-gold-50 px-3 py-2 text-xs text-maroon-900/70 ring-1 ring-gold-200">
              Development mode: your code is <button type="button" className="font-mono font-semibold underline" onClick={() => setCode(sent.devOtp)}>{sent.devOtp}</button>
            </p>
          )}
          {error && <Alert>{error}</Alert>}
          <div className="flex justify-between gap-2">
            <button type="button" onClick={() => setSent(null)} className="text-sm font-medium text-maroon-700 hover:underline">
              ← Change {isEmail ? 'email' : 'number'}
            </button>
            <Button type="submit" loading={busy} disabled={code.length !== 6}>
              Confirm
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

/** Logged-in member verifies their mobile (mandatory) or email (optional) with a 6-digit code. */
function Row({ channel, value, verified, optional, onDone }) {
  const [changing, setChanging] = useState(false);
  const [flash, setFlash] = useState('');
  const [step, setStep] = useState('idle'); // idle | sent
  const [code, setCode] = useState('');
  const [hint, setHint] = useState('');
  const [masked, setMasked] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);
  const title = channel === 'email' ? 'Email' : 'Mobile number';

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/account/verify/send', { channel });
      if (!data.sent) return onDone();
      setMasked(data.masked);
      setHint(data.devOtp || '');
      setStep('sent');
      setCooldown(60);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const confirm = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.post('/account/verify/confirm', { channel, code });
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl p-4 ring-1 ring-maroon-900/10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium text-maroon-900">
            {title} {optional && <span className="text-xs font-normal text-maroon-900/50">(optional)</span>}
          </p>
          <p className="text-sm text-maroon-900/60">{value || 'Not added'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {verified ? (
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-sm font-medium text-emerald-700 ring-1 ring-emerald-200">✓ Verified</span>
          ) : value && step === 'idle' ? (
            <Button variant="outline" loading={busy} onClick={send}>
              Verify
            </Button>
          ) : null}
          <button type="button" onClick={() => setChanging(true)} className="rounded-lg px-2 py-1 text-sm font-medium text-maroon-700 hover:bg-maroon-50">
            {value ? '✎ Change' : '+ Add'}
          </button>
        </div>
      </div>
      {flash && <p className="mt-2 text-sm text-emerald-700">{flash}</p>}
      {changing && (
        <ChangeContactModal
          channel={channel}
          current={value}
          onClose={() => setChanging(false)}
          onDone={(msg) => {
            setChanging(false);
            setStep('idle');
            setFlash(msg);
            onDone();
          }}
        />
      )}
      {!verified && step === 'sent' && (
        <form onSubmit={confirm} className="mt-3 space-y-2">
          <p className="text-sm text-maroon-900/60">Enter the 6-digit code sent to {masked}.</p>
          <div className="flex gap-2">
            <input className="input text-center font-mono text-lg tracking-[.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-label={`${title} code`} placeholder="••••••" />
            <Button type="submit" loading={busy} disabled={code.length !== 6}>
              Verify
            </Button>
          </div>
          {hint && (
            <p className="rounded-lg bg-gold-50 px-3 py-2 text-xs text-maroon-900/70 ring-1 ring-gold-200">
              Development mode: your code is <button type="button" className="font-mono font-semibold underline" onClick={() => setCode(hint)}>{hint}</button>
            </p>
          )}
          <button type="button" onClick={send} disabled={cooldown > 0} className="text-sm font-medium text-maroon-700 disabled:text-maroon-900/40">
            {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
          </button>
        </form>
      )}
      {error && <div className="mt-2"><Alert>{error}</Alert></div>}
    </div>
  );
}

export function ContactVerify() {
  const { user, refreshMe } = useAuth();
  if (!user) return null;
  return (
    <div className="space-y-3">
      <Row channel="mobile" value={user.mobile} verified={user.mobileVerified} onDone={refreshMe} />
      <Row channel="email" value={user.email} verified={user.emailVerified} optional onDone={refreshMe} />
    </div>
  );
}
