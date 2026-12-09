import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errorCode, errorMessage } from '../lib/api';
import { AuthLayout } from '../components/Layout';
import { Alert, Button, PasswordInput, TextInput } from '../components/ui';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await login(identifier, password);
      const dest = data.profile?.isPublished ? location.state?.from || '/dashboard' : '/profile/setup';
      navigate(dest, { replace: true, state: data.reactivated ? { flash: 'Welcome back! Your account has been reactivated.' } : undefined });
    } catch (err) {
      if (errorCode(err) === 'VERIFICATION_REQUIRED') {
        const d = err.response.data.error.details;
        navigate('/verify', { state: { identifier: d.identifier, verification: d.verification } });
        return;
      }
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Welcome back" subtitle="Log in with your Profile ID, email or mobile number.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {location.state?.flash && <Alert tone="success">{location.state.flash}</Alert>}
        <TextInput label="Profile ID, email or mobile" autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="e.g. KN001" required />
        <PasswordInput autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <div className="text-right">
          <Link to="/forgot-password" className="text-sm font-medium text-maroon-700 hover:underline">
            Forgot password?
          </Link>
        </div>
        {error && <Alert>{error}</Alert>}
        <Button type="submit" size="lg" loading={busy} className="w-full" disabled={!identifier || !password}>
          Log in
        </Button>
        <p className="text-center text-sm text-maroon-900/60">
          New here?{' '}
          <Link to="/register" className="font-medium text-maroon-700 hover:underline">
            Create a free account
          </Link>
        </p>
        {import.meta.env.DEV && (
          <p className="rounded-lg bg-gold-50 px-3 py-2 text-xs text-maroon-900/60 ring-1 ring-gold-200">
            Dev demo accounts: <code>groom@demo.kn</code> / <code>bride@demo.kn</code>, password <code>Demo@1234</code>
          </p>
        )}
      </form>
    </AuthLayout>
  );
}
