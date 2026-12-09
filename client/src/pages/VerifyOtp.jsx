import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import api, { errorMessage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { AuthLayout } from '../components/Layout';
import { Alert, Button } from '../components/ui';

function useCountdown(initial) {
  const [left, setLeft] = useState(initial);
  useEffect(() => {
    if (left <= 0) return undefined;
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return [left, setLeft];
}

function ChannelVerify({ channel, identifier, masked, verified, devOtp, onVerified }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [hint, setHint] = useState(devOtp);
  const [cooldown, setCooldown] = useCountdown(devOtp ? 60 : 0);
  const title = channel === 'email' ? 'Email' : 'Mobile';

  const verify = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/auth/verify-otp', { identifier, channel, code });
      onVerified(data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const resend = async () => {
    setError('');
    try {
      const { data } = await api.post('/auth/resend-otp', { identifier, channel });
      setInfo(`A new code was sent to ${masked}.`);
      if (data.devOtp) setHint(data.devOtp);
      setCooldown(60);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  if (verified) {
    return (
      <div className="flex items-center gap-3 rounded-xl bg-emerald-50 px-4 py-3 text-emerald-800 ring-1 ring-emerald-200">
        <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden="true">
          <path d="M9 16.2l-3.5-3.5L4 14.2l5 5 11-11-1.4-1.4z" />
        </svg>
        <span>
          <strong>{title} verified</strong> · {masked}
        </span>
      </div>
    );
  }

  return (
    <form onSubmit={verify} className="space-y-3 rounded-2xl border border-maroon-900/10 p-4">
      <div>
        <p className="font-medium text-maroon-900">{title} code</p>
        <p className="text-sm text-maroon-900/55">Sent to {masked}</p>
      </div>
      <div className="flex gap-2">
        <input
          className="input text-center font-mono text-lg tracking-[.4em]"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          aria-label={`${title} verification code`}
          placeholder="••••••"
        />
        <Button type="submit" loading={busy} disabled={code.length !== 6}>
          Verify
        </Button>
      </div>
      {hint && (
        <p className="rounded-lg bg-gold-50 px-3 py-2 text-xs text-maroon-900/70 ring-1 ring-gold-200">
          Development mode: your code is <button type="button" className="font-mono font-semibold underline" onClick={() => setCode(hint)}>{hint}</button>. Real codes are sent by {channel === 'email' ? 'email' : 'SMS'} in production.
        </p>
      )}
      {error && <Alert>{error}</Alert>}
      {info && !error && <p className="text-sm text-emerald-700">{info}</p>}
      <button type="button" onClick={resend} disabled={cooldown > 0} className="text-sm font-medium text-maroon-700 disabled:text-maroon-900/40">
        {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
      </button>
    </form>
  );
}

export default function VerifyOtp() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const { applySession } = useAuth();
  const [verification, setVerification] = useState(state?.verification);

  if (!state?.identifier) return <Navigate to="/login" replace />;

  const onVerified = (data) => {
    setVerification(data.verification);
    if (data.accessToken) {
      applySession(data);
      navigate(data.profile?.isPublished ? '/dashboard' : '/profile/setup', { replace: true });
    }
  };

  return (
    <AuthLayout title="Verify your mobile number" subtitle="Enter the 6-digit code we sent by SMS. This keeps Kalyana Neram free of fake accounts.">
      <div className="space-y-4">
        <ChannelVerify channel="mobile" identifier={state.identifier} masked={verification.maskedMobile} verified={verification.mobile} devOtp={state.devOtp?.mobile} onVerified={onVerified} />
        {verification.hasEmail !== false && <p className="text-sm text-maroon-900/60">Email verification is optional — you can do it later from Settings.</p>}
        <p className="text-xs text-maroon-900/50">Never share these codes with anyone — Kalyana Neram staff will never ask for them.</p>
      </div>
    </AuthLayout>
  );
}
