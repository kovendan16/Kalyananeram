import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { errorMessage, fieldErrors } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Alert, Button, Modal, PageLoader, PasswordInput, TextInput, Toggle } from '../components/ui';
import { PreferencesForm } from '../components/ProfileForms';
import { ContactVerify } from '../components/ContactVerify';
import { PushSettingsRow } from '../components/PushToggle';

function Card({ title, description, children }) {
  return (
    <section className="card space-y-4 p-6">
      <div>
        <h2 className="text-2xl font-semibold text-maroon-800">{title}</h2>
        {description && <p className="text-sm text-maroon-900/55">{description}</p>}
      </div>
      {children}
    </section>
  );
}

function Verification() {
  return (
    <div id="verify" className="scroll-mt-28">
      <Card title="Mobile & email" description="Verify or change your contact details. Mobile is required; email is optional (verify it to get free email alerts).">
        <ContactVerify />
      </Card>
    </div>
  );
}

function Alerts() {
  const { user, refreshMe } = useAuth();
  const [msg, setMsg] = useState('');
  const a = user?.alerts || {};
  const change = async (body) => {
    setMsg('');
    try {
      await api.patch('/account/alerts', body);
      await refreshMe();
      setMsg('Saved.');
    } catch (err) {
      setMsg(errorMessage(err));
    }
  };
  return (
    <Card title="Notifications & alerts" description="Get told when something important happens, even when the app is closed.">
      <PushSettingsRow />
      <Toggle label="Pop-ups: interests & shortlists" description="On every device where pop-ups are turned on." checked={a.push !== false} onChange={(v) => change({ push: v })} />
      <Toggle label="Pop-ups: new profiles" description="When a new bride/groom profile joins." checked={Boolean(a.pushNewProfiles)} onChange={(v) => change({ pushNewProfiles: v })} />
      <Toggle label="SMS: interests" description="When someone sends you an interest or accepts yours." checked={a.smsInterests !== false} onChange={(v) => change({ smsInterests: v })} disabled={!user?.mobileVerified} />
      <Toggle label="SMS: new profiles" description="When a new bride/groom profile joins (max a few per day)." checked={Boolean(a.smsNewProfiles)} onChange={(v) => change({ smsNewProfiles: v })} disabled={!user?.mobileVerified} />
      <Toggle label="Email alerts" description={user?.emailVerified ? 'Interests sent to you and accepted, by email.' : 'Verify your email above to turn this on.'} checked={a.email !== false && Boolean(user?.emailVerified)} onChange={(v) => change({ email: v })} disabled={!user?.emailVerified} />
      {!user?.mobileVerified && <p className="text-sm text-amber-800">Verify your mobile number above to receive SMS alerts.</p>}
      {msg && <p className="text-sm text-emerald-700">{msg}</p>}
    </Card>
  );
}

function Visibility() {
  const [hidden, setHidden] = useState(null);
  const [showcase, setShowcase] = useState(null);
  const [contactVis, setContactVis] = useState(null);
  const [msg, setMsg] = useState({ tone: '', text: '' });
  useEffect(() => {
    api.get('/profile/me').then((r) => {
      setHidden(r.data.profile.hiddenFromDiscovery);
      setShowcase(Boolean(r.data.profile.showInPublicShowcase));
      setContactVis(r.data.profile.contactVisibility || 'connections');
    });
  }, []);
  const change = async (body, text) => {
    setMsg({ tone: '', text: '' });
    try {
      const { data } = await api.patch('/profile/me/visibility', body);
      setHidden(data.hiddenFromDiscovery);
      setShowcase(data.showInPublicShowcase);
      // keep the current choice if the server didn't send one back (never leave both options unselected)
      setContactVis((prev) => data.contactVisibility || prev || 'connections');
      setMsg({ tone: 'ok', text });
    } catch (err) {
      setMsg({ tone: 'error', text: body.contactVisibility && err.response?.status === 422 ? 'Could not save this setting. The server may need a restart (npm run dev) — then try again.' : errorMessage(err) });
    }
  };
  return (
    <Card title="Privacy" description="Your email is never shown to other members. You choose who sees your mobile number.">
      <fieldset className="space-y-2" disabled={contactVis === null}>
        <legend className="font-medium text-maroon-900">Who can see my mobile number?</legend>
        {[
          ['connections', 'After I accept an interest (recommended)', 'Only members you are connected with — you both sent/accepted an interest — can see and call your number.'],
          ['members', 'Visible by default', 'Any member who can open your profile sees your number and can call you, without sending an interest.'],
        ].map(([v, l, d]) => (
          <label key={v} className={`flex cursor-pointer items-start gap-3 rounded-xl p-3 ring-1 transition ${contactVis === v ? 'bg-gold-50 ring-gold-300' : 'ring-maroon-900/10 hover:ring-gold-300'}`}>
            <input
              type="radio"
              name="contactVisibility"
              value={v}
              checked={contactVis === v}
              onChange={() => change({ contactVisibility: v }, v === 'members' ? 'Your mobile number is now visible to members who view your profile.' : 'Your mobile number is now shared only after you accept an interest.')}
              className="mt-1 accent-maroon-600"
            />
            <span>
              <span className="block font-medium text-ink">{l}</span>
              <span className="block text-sm text-maroon-900/60">{d}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <Toggle
        label="Hide my profile from discovery"
        description="You won't appear in search or recommendations. You can still browse."
        checked={!!hidden}
        disabled={hidden === null}
        onChange={(v) => change({ hiddenFromDiscovery: v }, v ? 'Your profile is now hidden from search and recommendations.' : 'Your profile is visible again.')}
      />
      <Toggle
        label="Feature me on the public home page"
        description="Shows your first name and initial, age, city and occupation with the default picture (never your photos or contact details) in Recently joined, to visitors who aren't logged in. On by default."
        checked={!!showcase}
        disabled={showcase === null}
        onChange={(v) => change({ showInPublicShowcase: v }, v ? 'You may now appear on the public home page.' : 'You no longer appear on the public home page.')}
      />
      {msg.text && <p className={msg.tone === 'error' ? 'text-sm text-red-700' : 'text-sm text-emerald-700'}>{msg.text}</p>}
      <p className="text-sm text-maroon-900/55">
        Control who sees each photo from{' '}
        <Link to="/profile/setup?step=photos" className="font-medium text-maroon-700 hover:underline">
          your photos
        </Link>
        .
      </p>
    </Card>
  );
}

function Safety() {
  return (
    <Card title="Safety" description="Report any profile or photo from its page. A human moderator reviews every report.">
      <Link to="/reports" className="font-medium text-maroon-700 hover:underline">
        View my reports and their status →
      </Link>
    </Card>
  );
}

function ChangePassword() {
  const { applySession, user, profile, refreshMe } = useAuth();
  const [v, setV] = useState({ currentPassword: '', newPassword: '' });
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState({ tone: '', text: '' });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setMsg({});
    try {
      const { data } = await api.post('/account/change-password', v);
      applySession({ accessToken: data.accessToken, user, profile });
      refreshMe().catch(() => {}); // clears the "temporary password" banner
      setV({ currentPassword: '', newPassword: '' });
      setMsg({ tone: 'success', text: 'Password changed. Other devices have been signed out.' });
    } catch (err) {
      setErrors(fieldErrors(err));
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title="Password">
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <PasswordInput label="Current password" autoComplete="current-password" value={v.currentPassword} onChange={(e) => setV({ ...v, currentPassword: e.target.value })} error={errors.currentPassword || errors.password} />
        <PasswordInput label="New password" autoComplete="new-password" value={v.newPassword} onChange={(e) => setV({ ...v, newPassword: e.target.value })} error={errors.newPassword} />
        {msg.text && <Alert tone={msg.tone} className="sm:col-span-2">{msg.text}</Alert>}
        <div className="sm:col-span-2">
          <Button type="submit" loading={busy} disabled={!v.currentPassword || !v.newPassword}>
            Change password
          </Button>
        </div>
      </form>
    </Card>
  );
}

function DangerZone() {
  const { clear } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const close = () => {
    setMode(null);
    setPassword('');
    setConfirm('');
    setError('');
  };
  const run = async () => {
    setBusy(true);
    setError('');
    try {
      await api.post(mode === 'delete' ? '/account/delete' : '/account/deactivate', { password });
      clear();
      navigate('/login', {
        replace: true,
        state: { flash: mode === 'delete' ? 'Your account and profile have been deleted.' : 'Your account is deactivated. Log in any time to reactivate it.' },
      });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const logoutAll = async () => {
    await api.post('/auth/logout-all');
    clear();
    navigate('/login', { replace: true, state: { flash: 'Signed out of all devices.' } });
  };

  return (
    <Card title="Account">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-medium">Sign out everywhere</p>
          <p className="text-sm text-maroon-900/55">Ends every session on all devices.</p>
        </div>
        <Button variant="outline" onClick={logoutAll}>
          Sign out all devices
        </Button>
      </div>
      <div className="flex flex-col gap-4 border-t border-maroon-900/8 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-medium">Deactivate account</p>
          <p className="text-sm text-maroon-900/55">Hides your profile. Log in again any time to reactivate.</p>
        </div>
        <Button variant="danger-outline" onClick={() => setMode('deactivate')}>
          Deactivate
        </Button>
      </div>
      <div className="flex flex-col gap-4 border-t border-maroon-900/8 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-medium text-red-700">Delete account</p>
          <p className="text-sm text-maroon-900/55">Permanently removes your profile, photos and preferences. This cannot be undone.</p>
        </div>
        <Button variant="danger" onClick={() => setMode('delete')}>
          Delete
        </Button>
      </div>

      <Modal open={!!mode} onClose={close} title={mode === 'delete' ? 'Delete your account?' : 'Deactivate your account?'}>
        <div className="space-y-4">
          <p className="text-sm text-maroon-900/70">
            {mode === 'delete'
              ? 'Your profile, photos and preferences will be permanently deleted and your email and mobile released.'
              : 'Your profile will be hidden from everyone until you log in again.'}
          </p>
          <PasswordInput label="Confirm with your password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          {mode === 'delete' && <TextInput label='Type "DELETE" to confirm' value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
          {error && <Alert>{error}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button variant="danger" loading={busy} disabled={!password || (mode === 'delete' && confirm !== 'DELETE')} onClick={run}>
              {mode === 'delete' ? 'Delete permanently' : 'Deactivate'}
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  );
}

export default function Settings() {
  useEffect(() => {
    if (window.location.hash) setTimeout(() => document.querySelector(window.location.hash)?.scrollIntoView({ behavior: 'smooth' }), 50);
  }, []);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-4xl font-semibold text-maroon-800">Settings</h1>
      <Verification />
      <Alerts />
      <Visibility />
      <Safety />
      <ChangePassword />
      <DangerZone />
    </div>
  );
}

export function PreferencesPage() {
  const [data, setData] = useState(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    api.get('/profile/me').then((r) => setData(r.data));
  }, []);
  if (!data) return <PageLoader label="Loading your preferences…" />;
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-4xl font-semibold text-maroon-800">Partner preferences</h1>
        <p className="text-maroon-900/60">Recommendations are ranked by how well you fit each other's preferences.</p>
      </div>
      {saved && <Alert tone="success">Preferences saved. Your recommendations have been updated.</Alert>}
      <div className="card p-5 sm:p-8">
        <PreferencesForm
          preferences={data.preferences}
          profile={data.profile}
          submitLabel="Save preferences"
          onSaved={(d) => {
            setData(d);
            setSaved(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      </div>
    </div>
  );
}
