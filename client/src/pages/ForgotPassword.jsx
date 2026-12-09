import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { errorMessage, fieldErrors } from '../lib/api';
import { AuthLayout } from '../components/Layout';
import { Alert, Button, PasswordInput, TextInput } from '../components/ui';

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [step, setStep] = useState('request');
  const [identifier, setIdentifier] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [devOtp, setDevOtp] = useState('');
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

  const request = (e) => {
    e.preventDefault();
    run(async () => {
      const { data } = await api.post('/auth/forgot-password', { identifier });
      setDevOtp(data.devOtp || '');
      setStep('reset');
    });
  };
  const reset = (e) => {
    e.preventDefault();
    run(async () => {
      await api.post('/auth/reset-password', { identifier, code, newPassword });
      navigate('/login', { replace: true, state: { flash: 'Password updated. Please log in with your new password.' } });
    });
  };

  return (
    <AuthLayout title="Reset your password" subtitle={step === 'request' ? "Enter your email or mobile and we'll send a reset code." : `If an account exists for ${identifier}, a code has been sent.`}>
      {step === 'request' ? (
        <form onSubmit={request} className="space-y-4">
          <TextInput label="Email or mobile" autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} error={errors.identifier} required />
          {error && <Alert>{error}</Alert>}
          <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!identifier}>
            Send code
          </Button>
        </form>
      ) : (
        <form onSubmit={reset} className="space-y-4">
          <TextInput label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} error={errors.code} />
          {devOtp && <p className="text-xs text-maroon-900/60">Development mode code: <code className="font-semibold">{devOtp}</code></p>}
          <PasswordInput label="New password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} error={errors.newPassword} hint="At least 8 characters with a letter and a number" />
          {error && <Alert>{error}</Alert>}
          <Button type="submit" size="lg" className="w-full" loading={busy} disabled={code.length !== 6 || !newPassword}>
            Update password
          </Button>
          <button type="button" className="w-full text-sm text-maroon-700" onClick={() => setStep('request')}>
            Use a different email or mobile
          </button>
        </form>
      )}
      <p className="mt-6 text-center text-sm">
        <Link to="/login" className="font-medium text-maroon-700 hover:underline">
          Back to log in
        </Link>
      </p>
    </AuthLayout>
  );
}
