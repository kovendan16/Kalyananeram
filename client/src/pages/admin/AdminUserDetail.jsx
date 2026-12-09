import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import adminApi from '../../lib/adminApi';
import { errorMessage, fieldErrors } from '../../lib/api';
import { useAdmin } from '../../context/AdminAuthContext';
import { RequirePermission, StatusBadge, fmtDate } from '../../components/admin/AdminLayout';
import { VerificationBadges } from '../../components/Badges';
import { STAGES, VerificationStageBadge, VerificationSteps } from '../../components/VerificationStage';
import { managedLabel } from '../../components/VerificationRequest';
import { Alert, Button, ErrorState, Modal, PageLoader, SelectInput, TextArea, TextInput, cx } from '../../components/ui';
import { heightLabel, label, listLabel } from '../../lib/format';

const ACTIONS = {
  warn: { label: 'Warn', verb: 'Send warning', tone: 'outline', help: 'Records a formal warning on the account. Status does not change.' },
  restrict: { label: 'Restrict', verb: 'Restrict account', tone: 'outline', help: 'Member can log in and browse, but is hidden from discovery.' },
  suspend: { label: 'Suspend', verb: 'Suspend account', tone: 'danger-outline', help: 'Signs the member out everywhere and blocks login. Profile is hidden.' },
  ban: { label: 'Ban permanently', verb: 'Ban permanently', tone: 'danger', help: 'Permanent block. Only use where clearly justified; the reason is kept in the audit log.' },
  restore: { label: 'Restore', verb: 'Restore account', tone: 'primary', help: 'Lifts the current restriction, suspension or ban.' },
  delete: { label: 'Delete account', verb: 'Delete permanently', tone: 'danger', help: 'Removes the profile, photos and preferences and scrubs personal data. Moderation history is kept. Cannot be undone.' },
};

function ActionModal({ action, user, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [duration, setDuration] = useState('7');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!action) return null;
  const meta = ACTIONS[action];

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setErrors({});
    try {
      if (action === 'delete') await adminApi.post(`/users/${user.id}/delete`, { reason });
      else await adminApi.post(`/users/${user.id}/moderate`, { action, reason, ...(action === 'suspend' && duration ? { durationDays: Number(duration) } : {}) });
      onDone(`${meta.label} applied to ${user.fullName}.`);
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title={`${meta.label}: ${user.fullName}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-maroon-900/65">{meta.help}</p>
        {action === 'suspend' && (
          <SelectInput
            label="Duration"
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            placeholder="Until manually restored"
            options={[1, 3, 7, 14, 30, 90].map((d) => ({ value: String(d), label: `${d} day${d > 1 ? 's' : ''}` }))}
            error={errors.durationDays}
          />
        )}
        <TextArea
          label="Reason (recorded in the audit log)"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={1000}
          placeholder="What happened and what evidence supports this decision?"
          error={errors.reason}
        />
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant={meta.tone === 'primary' ? 'primary' : 'danger'} loading={busy} disabled={reason.trim().length < 5}>
            {meta.verb}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Admin sets a temporary password for the member; shown once, then the admin passes it on securely. */
/** Staff correct a member's name, contact and location. Only changed fields are sent. */
function EditMemberModal({ user, profile, onClose, onDone }) {
  const initial = {
    fullName: user.fullName || '',
    displayName: profile?.displayName || '',
    email: user.contactMasked ? '' : user.email || '',
    mobile: user.contactMasked ? '' : (user.mobile || '').replace(/^\+91/, ''),
    city: user.location?.city || '',
    state: user.location?.state || '',
    community: user.community || profile?.community || '',
  };
  const [form, setForm] = useState(initial);
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const changes = Object.fromEntries(Object.entries(form).filter(([k, v]) => v.trim() !== initial[k].trim() && !(user.contactMasked && (k === 'email' || k === 'mobile'))));
  const contactChanged = 'email' in changes || 'mobile' in changes;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setErrors({});
    try {
      const { data } = await adminApi.patch(`/users/${user.id}`, { reason, ...changes });
      onDone(`Saved: ${data.changed.join(', ')}.`);
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title={`Edit details: ${user.fullName}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextInput label="Full name" value={form.fullName} onChange={set('fullName')} error={errors.fullName} />
          <TextInput label="Display name (on profile)" value={form.displayName} onChange={set('displayName')} error={errors.displayName} />
          {!user.contactMasked && (
            <>
              <TextInput label="Mobile number" inputMode="tel" value={form.mobile} onChange={set('mobile')} error={errors.mobile} />
              <TextInput label="Email (optional)" type="email" value={form.email} onChange={set('email')} error={errors.email} hint="Leave empty to remove" />
            </>
          )}
          <TextInput label="City" value={form.city} onChange={set('city')} error={errors.city} />
          <TextInput label="State" value={form.state} onChange={set('state')} error={errors.state} />
          <TextInput label="Community" value={form.community} onChange={set('community')} error={errors.community} className="sm:col-span-2" />
        </div>
        {user.contactMasked && <p className="text-xs text-maroon-900/55">Contact details are hidden for your role, so they can't be edited here.</p>}
        {contactChanged && <Alert tone="warning">The new mobile/email will show as <strong>not verified</strong> until the member confirms it with a code.</Alert>}
        <TextArea label="Reason (recorded in the audit log)" required value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} placeholder="e.g. Member called from registered mobile; spelling of name corrected" error={errors.reason} />
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy} disabled={!Object.keys(changes).length || reason.trim().length < 5}>
            Save changes
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ResetPasswordModal({ user, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [mode, setMode] = useState('generate');
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setErrors({});
    try {
      const { data } = await adminApi.post(`/users/${user.id}/reset-password`, { reason, ...(mode === 'type' ? { password: typed } : {}) });
      setResult(data.temporaryPassword);
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title={`Reset password: ${user.fullName}`} onClose={result ? () => onDone('Password reset. The member was signed out and will be asked to choose a new password.') : onClose}>
      {result ? (
        <div className="space-y-4">
          <Alert tone="success" title="Temporary password created">
            It's shown only once. Share it with the member through a trusted channel — never by public message.
          </Alert>
          <div className="flex items-center gap-2">
            <code className="flex-1 rounded-xl bg-sand px-4 py-3 text-center font-mono text-lg tracking-wider text-maroon-900 select-all">{result}</code>
            <Button
              variant="outline"
              onClick={async () => {
                await navigator.clipboard?.writeText(result);
                setCopied(true);
              }}
            >
              {copied ? 'Copied ✓' : 'Copy'}
            </Button>
          </div>
          <p className="text-sm text-maroon-900/65">The member has been signed out everywhere. After logging in with this password, they'll be asked to set their own.</p>
          <div className="flex justify-end">
            <Button onClick={() => onDone('Password reset. The member was signed out and will be asked to choose a new password.')}>Done</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-maroon-900/65">Use this when a member can't reset their own password. Confirm their identity first (e.g. call their registered mobile).</p>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-maroon-900/80">New password</legend>
            {[
              ['generate', 'Generate a temporary password (recommended)'],
              ['type', 'Type a password'],
            ].map(([v, l]) => (
              <label key={v} className="flex items-center gap-2 text-sm">
                <input type="radio" name="mode" value={v} checked={mode === v} onChange={() => setMode(v)} className="accent-maroon-600" /> {l}
              </label>
            ))}
          </fieldset>
          {mode === 'type' && (
            <TextInput label="Password" value={typed} onChange={(e) => setTyped(e.target.value)} error={errors.password} hint="At least 8 characters with a letter and a number" autoComplete="off" />
          )}
          <TextArea label="Reason (recorded in the audit log)" required value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} placeholder="e.g. Member called from registered mobile, forgot password" error={errors.reason} />
          {error && <Alert>{error}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={busy} disabled={reason.trim().length < 5 || (mode === 'type' && !typed)}>
              Reset password
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function Info({ rows }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {rows
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-maroon-900/50">{k}</dt>
            <dd className="text-maroon-900">{v}</dd>
          </div>
        ))}
    </dl>
  );
}

function Detail() {
  const { id } = useParams();
  const { can } = useAdmin();
  const [state, setState] = useState({ data: null, error: '', notFound: false });
  const [action, setAction] = useState(null);
  const [resetting, setResetting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [flash, setFlash] = useState('');

  const load = useCallback(() => {
    adminApi
      .get(`/users/${id}`)
      .then((r) => setState({ data: r.data, error: '', notFound: false }))
      .catch((err) => setState({ data: null, error: errorMessage(err), notFound: err.response?.status === 404 }));
  }, [id]);
  useEffect(load, [load]);

  if (state.notFound) return <ErrorState message="This member doesn't exist." />;
  if (state.error) return <ErrorState message={state.error} onRetry={load} />;
  if (!state.data) return <PageLoader />;

  const { user: u, profile: p, preferences: pref, photos, history, stats, activity, verification } = state.data;
  const deleted = u.status === 'deleted';
  const restricted = ['restricted', 'suspended', 'banned'].includes(u.status);
  const available = deleted
    ? []
    : [
        can('users:moderate') && 'warn',
        can('users:moderate') && !restricted && 'restrict',
        can('users:moderate') && !['suspended', 'banned'].includes(u.status) && 'suspend',
        can('users:ban') && u.status !== 'banned' && 'ban',
        restricted && (u.status === 'banned' ? can('users:ban') : can('users:moderate')) && 'restore',
        can('users:delete') && 'delete',
      ].filter(Boolean);

  return (
    <div className="space-y-6">
      <Link to="/admin/users" className="text-sm font-medium text-maroon-700 hover:underline">
        ← All members
      </Link>
      {flash && <Alert tone="success">{flash}</Alert>}

      <header className="card flex flex-col gap-4 p-6 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-4xl font-semibold text-maroon-800">{u.fullName}</h1>
            <StatusBadge status={u.status} />
          </div>
          <p className="mt-1 text-sm text-maroon-900/60">
            {p?.profileCode && <span className="font-mono">{p.profileCode} · </span>}
            {label(u.gender)} · {u.age} yrs · joined {fmtDate(u.createdAt)}
          </p>
          {state.data.ban && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-2.5 py-1 text-sm text-red-800 ring-1 ring-red-200">
              Email + mobile blocked from re-registering · <strong>{state.data.ban.attempts}</strong> blocked attempt{state.data.ban.attempts === 1 ? '' : 's'}
            </p>
          )}
          {state.data.createdByAdmin && <p className="mt-1 text-xs text-maroon-900/50">Account created by staff (assisted registration)</p>}
          {u.statusReason && restricted && (
            <p className="mt-2 text-sm text-maroon-900/70">
              <strong>Reason:</strong> {u.statusReason}
              {u.statusUntil && <> · until {fmtDate(u.statusUntil, true)}</>}
            </p>
          )}
          {p && <VerificationBadges badges={p.badges} className="mt-3" />}
        </div>
        {(available.length > 0 || (can('users:reset_password') && !deleted) || (can('users:edit') && !deleted)) && (
          <div className="flex flex-wrap gap-2 sm:max-w-xs sm:justify-end">
            {can('users:edit') && !deleted && (
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                ✎ Edit details
              </Button>
            )}
            {can('users:reset_password') && !deleted && (
              <Button size="sm" variant="outline" onClick={() => setResetting(true)}>
                Reset password
              </Button>
            )}
            {available.map((a) => (
              <Button key={a} size="sm" variant={ACTIONS[a].tone} onClick={() => setAction(a)}>
                {ACTIONS[a].label}
              </Button>
            ))}
          </div>
        )}
      </header>

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <section className="card space-y-4 p-6">
            <h2 className="text-2xl font-semibold text-maroon-800">Account</h2>
            <Info
              rows={[
                ['Email', <span key="e">{u.email || '—'} {u.email && u.emailVerified && <span className="text-emerald-700">✓ verified</span>}</span>],
                ['Mobile', <span key="m">{u.mobile} {u.mobileVerified && <span className="text-emerald-700">✓ verified</span>}</span>],
                ['Date of birth', fmtDate(u.dob)],
                ['Profile created by', label(u.profileCreatedBy)],
                ['Last login', fmtDate(u.lastLoginAt, true)],
                ['Last active', fmtDate(u.lastActiveAt, true)],
                ['Active sessions', stats.activeSessions],
                ['Profile views received', stats.viewsReceived],
              ]}
            />
            {u.contactMasked && <p className="text-xs text-maroon-900/50">Contact details are masked for your role.</p>}
          </section>

          {verification && <VerificationCard v={verification} userId={u.id} canEdit={can('verifications:review')} onSaved={load} />}
          {activity && <ActivityCard a={activity} />}

          {p ? (
            <section className="card space-y-4 p-6">
              <div className="flex items-baseline justify-between">
                <h2 className="text-2xl font-semibold text-maroon-800">Matrimonial profile</h2>
                <span className="text-sm text-maroon-900/55">
                  {p.isPublished ? 'Published' : 'Draft'} · {p.completeness}% complete{p.hiddenFromDiscovery ? ' · hidden by member' : ''}
                </span>
              </div>
              <Info
                rows={[
                  ['Display name', p.displayName],
                  ['Height', heightLabel(p.heightCm)],
                  ['Marital status', label(p.maritalStatus)],
                  ['Religion / community', [p.religion, p.community, p.subCommunity].filter(Boolean).join(' · ')],
                  ['Mother tongue', p.motherTongue],
                  ['Education', [label(p.educationLevel), p.educationDetail].filter(Boolean).join(' — ')],
                  ['Occupation', [p.occupation, label(p.occupationSector)].filter(Boolean).join(' · ')],
                  ['Monthly income', label(p.monthlyIncome)],
                  ['Lifestyle', [p.diet && label(p.diet), p.smoking && `Smoking: ${label(p.smoking)}`, p.drinking && `Drinking: ${label(p.drinking)}`].filter(Boolean).join(' · ')],
                  ['Location', [p.city, p.state, p.country].filter(Boolean).join(', ')],
                  ['Family', [label(p.family?.familyType), p.family?.familyLocation].filter(Boolean).join(' · ')],
                ]}
              />
              {p.about && <p className="rounded-xl bg-sand/50 p-4 text-sm whitespace-pre-line text-maroon-900/80">{p.about}</p>}
              {pref && (
                <p className="text-sm text-maroon-900/65">
                  <strong className="text-maroon-800">Looking for:</strong> {pref.ageMin}–{pref.ageMax} yrs · {listLabel(pref.religions)} · {listLabel(pref.motherTongues)}
                </p>
              )}
            </section>
          ) : (
            <section className="card p-6 text-sm text-maroon-900/55">{deleted ? 'Profile data was removed when this account was deleted.' : 'No profile.'}</section>
          )}

          {photos.length > 0 && (
            <section className="card p-6">
              <h2 className="mb-4 text-2xl font-semibold text-maroon-800">Photos</h2>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                {photos.map((ph) => (
                  <figure key={ph.id} className="overflow-hidden rounded-xl bg-sand">
                    <img src={ph.url} alt="Member photo" className="aspect-[4/5] w-full object-cover" />
                    <figcaption className="px-2 py-1 text-[11px] text-maroon-900/60">
                      {ph.isPrimary ? 'Primary · ' : ''}
                      {ph.visibility === 'connections' ? 'Connections only' : 'All members'}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <section className="card p-6">
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="text-2xl font-semibold text-maroon-800">Moderation history</h2>
              {can('audit:view') && (
                <Link to={`/admin/audit?targetId=${u.id}`} className="text-xs font-medium text-maroon-700 hover:underline">
                  Audit trail →
                </Link>
              )}
            </div>
            {history.length ? (
              <ol className="relative space-y-5 border-l border-gold-200 pl-5">
                {history.map((h) => (
                  <li key={h.id} className="relative">
                    <span className="absolute top-1.5 -left-[25px] size-2.5 rounded-full bg-maroon-500 ring-4 ring-white" />
                    <p className="text-sm font-semibold text-maroon-800">
                      {ACTIONS[h.action]?.label || h.action}
                      {h.until && <span className="font-normal text-maroon-900/55"> · until {fmtDate(h.until)}</span>}
                    </p>
                    <p className="text-sm text-maroon-900/75">{h.reason}</p>
                    <p className="mt-0.5 text-xs text-maroon-900/45">
                      {h.admin ? `${h.admin.name} (${h.admin.role})` : 'Unknown admin'} · {fmtDate(h.createdAt, true)}
                    </p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-maroon-900/55">No moderation actions on this account.</p>
            )}
          </section>
          <section className={cx('card p-6 text-sm text-maroon-900/60')}>
            <h2 className="mb-2 text-xl font-semibold text-maroon-800">Identity verification</h2>
            <p>Verification cases and provider results will appear here in Phase 2. Raw Aadhaar data is never stored or shown.</p>
          </section>
        </aside>
      </div>

      {editing && (
        <EditMemberModal
          user={u}
          profile={p}
          onClose={() => setEditing(false)}
          onDone={(msg) => {
            setEditing(false);
            setFlash(msg);
            load();
          }}
        />
      )}
      {resetting && (
        <ResetPasswordModal
          user={u}
          onClose={() => setResetting(false)}
          onDone={(msg) => {
            setResetting(false);
            setFlash(msg);
            load();
          }}
        />
      )}
      {action && (
        <ActionModal
          action={action}
          user={u}
          onClose={() => setAction(null)}
          onDone={(msg) => {
            setAction(null);
            setFlash(msg);
            load();
          }}
        />
      )}
    </div>
  );
}

const CHECKS = [
  ['contact', '📞 Contact number', 'Called the number; it belongs to the member or their family'],
  ['photo', '🖼 Photos', 'Photos are genuine and show the bride/groom'],
  ['details', '📋 Profile details', 'Personal, education, job and family details confirmed'],
  ['consent', '💍 Marriage consent', 'The bride/groom personally confirmed they know about this profile and want to marry'],
];

/** Yellow -> blue -> green verification, done by the team. Stage follows from the ticked checks. */
function VerificationCard({ v, userId, canEdit, onSaved }) {
  const [checks, setChecks] = useState(v.checks);
  const [note, setNote] = useState(v.note || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ tone: '', text: '' });
  const blue = checks.contact && checks.photo && checks.details;
  const preview = blue && checks.consent ? 'consent_verified' : blue ? 'details_verified' : 'in_progress';
  const toggle = (k) => setChecks((c) => {
    const next = { ...c, [k]: !c[k] };
    if (k !== 'consent' && !next[k]) next.consent = false; // green needs blue
    return next;
  });
  const save = async (started = true, override) => {
    setBusy(true);
    setMsg({});
    try {
      await adminApi.post(`/users/${userId}/verification`, { started, checks: override || checks, note });
      setMsg({ tone: 'success', text: 'Verification saved.' });
      onSaved();
    } catch (err) {
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };
  const none = { contact: false, photo: false, details: false, consent: false };
  return (
    <section className="card space-y-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold text-maroon-800">Verification</h2>
        {v.stage !== 'none' ? <VerificationStageBadge stage={v.stage} /> : <span className="rounded-full bg-sand px-2.5 py-0.5 text-xs font-semibold text-maroon-900/60" title="Members see the yellow 'Verification in progress' badge">⚪ Not started · shows 🟡 to members</span>}
      </div>
      {v.reviewNeeded && <Alert tone="warning">⚠ The member changed their details or photos after the last verification. Please re-check.</Alert>}
      <VerificationSteps stage={v.stage} />
      {v.request && (
        <div className="rounded-xl bg-sky-50/70 p-4 text-sm ring-1 ring-sky-200">
          <p className="font-semibold text-sky-900">📩 Member requested verification · {fmtDate(v.request.requestedAt, true)}</p>
          <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            <div><dt className="inline text-maroon-900/60">Profile managed by: </dt><dd className="inline font-medium">{managedLabel(v.request.managedBy)}</dd></div>
            <div>
              <dt className="inline text-maroon-900/60">Bride/groom's number: </dt>
              <dd className="inline font-medium">
                {v.request.contactMasked ? v.request.candidateMobile : <a href={`tel:${v.request.candidateMobile}`} className="text-maroon-700 underline">{v.request.candidateMobile}</a>}
              </dd>
            </div>
            {v.request.bestTime && <div><dt className="inline text-maroon-900/60">Best time: </dt><dd className="inline font-medium">{v.request.bestTime}</dd></div>}
            {v.request.message && <div className="sm:col-span-2"><dt className="inline text-maroon-900/60">Message: </dt><dd className="inline">{v.request.message}</dd></div>}
          </dl>
          <p className="mt-2 text-xs text-sky-900/70">Call this number to confirm marriage consent (green) — speak to the bride/groom personally.</p>
        </div>
      )}

      {canEdit ? (
        <>
          {v.stage === 'none' && (
            <Button variant="outline" loading={busy} onClick={() => save(true, none)}>
              🟡 Start verification (mark in progress)
            </Button>
          )}
          <ul className="space-y-2">
            {CHECKS.map(([k, l, help]) => {
              const disabled = k === 'consent' && !blue;
              return (
                <li key={k}>
                  <label className={cx('flex items-start gap-3 rounded-xl p-3 ring-1 transition', checks[k] ? 'bg-emerald-50/60 ring-emerald-200' : 'bg-white ring-maroon-900/10', disabled ? 'opacity-50' : 'cursor-pointer hover:ring-gold-300')}>
                    <input type="checkbox" className="mt-1 size-4 accent-emerald-600" checked={checks[k]} disabled={disabled} onChange={() => toggle(k)} />
                    <span>
                      <span className="block font-medium text-ink">{l}</span>
                      <span className="block text-xs text-maroon-900/60">{disabled ? 'Verify contact, photos and details first.' : help}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <TextArea label="Internal note (admins only)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="e.g. Spoke to the mother on 6 Dec; groom confirmed on a second call." />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-maroon-900/65">
              Will show as: <VerificationStageBadge stage={preview} />
            </p>
            <div className="flex gap-2">
              {v.stage !== 'none' && (
                <Button variant="ghost" className="text-red-700" loading={busy} onClick={() => save(false, none)}>
                  Remove verification
                </Button>
              )}
              <Button loading={busy} onClick={() => save(true)}>
                Save verification
              </Button>
            </div>
          </div>
          {msg.text && <Alert tone={msg.tone}>{msg.text}</Alert>}
        </>
      ) : (
        <p className="text-sm text-maroon-900/60">Only Super Admins and Verification Managers can change verification.</p>
      )}

      {v.history.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-maroon-700">History ({v.history.length})</summary>
          <ul className="mt-2 divide-y divide-maroon-900/5">
            {v.history.map((h, i) => (
              <li key={i} className="py-2">
                <span className="font-medium">{STAGES[h.stage]?.label || 'Not verified'}</span> · by {h.by} · {fmtDate(h.at, true)}
                {h.note && <span className="block text-xs text-maroon-900/60 italic">“{h.note}”</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

/** Interests sent/received, unlocked contacts and calls for this member. */
function ActivityCard({ a }) {
  const when = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
  const breakdown = (x) => [x.pending && `${x.pending} pending`, x.accepted && `${x.accepted} accepted`, x.declined && `${x.declined} declined`, x.withdrawn && `${x.withdrawn} withdrawn`].filter(Boolean).join(' · ') || 'None yet';
  const MemberLink = ({ m }) => (m.profileCode ? <Link to={`/admin/users/${m.userId}`} className="font-medium text-maroon-700 hover:underline">{m.name} <span className="font-mono text-xs text-maroon-900/50">{m.profileCode}</span></Link> : <span className="text-maroon-900/50">{m.name}</span>);
  const tiles = [
    ['💌', 'Interests sent', a.interestsSent.total, breakdown(a.interestsSent)],
    ['📥', 'Interests received', a.interestsReceived.total, breakdown(a.interestsReceived)],
    ['🔓', 'Contacts unlocked', a.contactsUnlocked, 'Accepted interests (both ways)'],
    ['📞', 'Calls', a.callsMade + a.callsReceived, `${a.callsMade} made · ${a.callsReceived} received`],
  ];
  return (
    <section className="card space-y-5 p-6">
      <h2 className="text-2xl font-semibold text-maroon-800">Interests &amp; contacts</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(([icon, l, n, sub]) => (
          <div key={l} className="rounded-xl bg-sand/60 p-4">
            <p className="text-sm font-medium text-maroon-600">
              <span aria-hidden="true">{icon}</span> {l}
            </p>
            <p className="mt-1 font-serif text-3xl font-semibold text-maroon-800 tabular-nums">{n}</p>
            <p className="mt-1 text-xs text-maroon-900/55">{sub}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div>
          <h3 className="mb-2 font-semibold text-maroon-800">Unlocked contacts</h3>
          {a.connections.length ? (
            <ul className="divide-y divide-maroon-900/5 text-sm">
              {a.connections.map((c, i) => (
                <li key={i} className="flex items-center justify-between gap-3 py-2">
                  <MemberLink m={c.member} />
                  <span className="shrink-0 text-xs text-maroon-900/55">{c.direction === 'sent' ? 'They accepted' : 'Accepted by member'} · {when(c.since)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-maroon-900/50">No unlocked contacts yet.</p>
          )}
        </div>
        <div>
          <h3 className="mb-2 font-semibold text-maroon-800">Recent calls</h3>
          {a.recentCalls.length ? (
            <ul className="divide-y divide-maroon-900/5 text-sm">
              {a.recentCalls.map((c, i) => (
                <li key={i} className="flex items-center justify-between gap-3 py-2">
                  <span className="flex items-center gap-2">
                    <span className={c.direction === 'outgoing' ? 'text-emerald-700' : 'text-sky-700'} title={c.direction}>
                      {c.direction === 'outgoing' ? '↗' : '↙'}
                    </span>
                    <MemberLink m={c.member} />
                  </span>
                  <span className="shrink-0 text-xs text-maroon-900/55">{c.direction === 'outgoing' ? 'Called' : 'Was called'} · {when(c.at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-maroon-900/50">No calls recorded yet.</p>
          )}
        </div>
      </div>
      <p className="text-xs text-maroon-900/45">Calls are counted when a member taps the Call button; call content and duration are never recorded.</p>
    </section>
  );
}

export default function AdminUserDetail() {
  return (
    <RequirePermission perm="users:view">
      <Detail />
    </RequirePermission>
  );
}
