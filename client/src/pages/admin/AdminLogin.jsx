import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAdmin } from '../../context/AdminAuthContext';
import { errorMessage } from '../../lib/api';
import { LogoMark } from '../../components/Logo';
import { Alert, Button, PageLoader, PasswordInput, TextInput } from '../../components/ui';

export default function AdminLogin() {
  const { status, login } = useAdmin();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (status === 'loading') return <PageLoader />;
  if (status === 'authenticated') return <Navigate to="/admin" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(email, password);
      navigate(location.state?.from || '/admin', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-maroon-900 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <LogoMark className="size-20" light />
          <h1 className="mt-3 font-serif text-3xl font-semibold text-cream">Admin console</h1>
          <p className="text-sm text-cream/60">Kalyana Neram staff only. All activity is logged.</p>
        </div>
        <form onSubmit={submit} className="card space-y-4 p-6">
          <TextInput label="Work email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <PasswordInput autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          {error && <Alert>{error}</Alert>}
          <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!email || !password}>
            Sign in
          </Button>
          {import.meta.env.DEV && (
            <p className="rounded-lg bg-gold-50 px-3 py-2 text-xs text-maroon-900/60 ring-1 ring-gold-200">
              Dev Super Admin: <code>superadmin@kalyananeram.local</code> / <code>Admin@123456</code>
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
