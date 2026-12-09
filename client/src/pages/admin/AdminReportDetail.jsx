import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import adminApi from '../../lib/adminApi';
import { errorMessage, fieldErrors } from '../../lib/api';
import { label } from '../../lib/format';
import { useAdmin } from '../../context/AdminAuthContext';
import { RequirePermission, StatusBadge, fmtDate } from '../../components/admin/AdminLayout';
import { VerificationBadges } from '../../components/Badges';
import { Alert, Button, ErrorState, Modal, PageLoader, SelectInput, TextArea } from '../../components/ui';
import { ReportStatus } from './AdminReports';

const MOD_ACTIONS = {
  warn: { label: 'Warn member', perm: 'users:moderate' },
  restrict: { label: 'Restrict', perm: 'users:moderate' },
  suspend: { label: 'Suspend', perm: 'users:moderate' },
  ban: { label: 'Ban permanently', perm: 'users:ban' },
};

function ActionDialog({ dialog, report, onClose, onDone }) {
  const [text, setText] = useState('');
  const [resolution, setResolution] = useState('');
  const [duration, setDuration] = useState('7');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const isStatus = dialog.type === 'status';
  const title = isStatus ? `Mark as ${label(dialog.value)}` : dialog.type === 'photo' ? (dialog.hidden ? 'Hide this photo' : 'Restore this photo') : `${MOD_ACTIONS[dialog.value].label}: ${report.reportedName}`;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setErrors({});
    try {
      if (isStatus) await adminApi.post(`/reports/${report.id}/status`, { status: dialog.value, note: text || undefined, resolution: resolution || undefined });
      else if (dialog.type === 'photo') await adminApi.post(`/photos/${dialog.photoId}/visibility`, { hidden: dialog.hidden, reason: text });
      else
        await adminApi.post(`/users/${report.reportedId}/moderate`, {
          action: dialog.value,
          reason: text,
          reportId: report.id,
          ...(dialog.value === 'suspend' && duration ? { durationDays: Number(duration) } : {}),
        });
      onDone(`${title} — done.`);
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const needsReason = !isStatus;
  return (
    <Modal open title={title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {dialog.type === 'moderate' && dialog.value === 'suspend' && (
          <SelectInput
            label="Duration"
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            placeholder="Until manually restored"
            options={[1, 3, 7, 14, 30, 90].map((d) => ({ value: String(d), label: `${d} day${d > 1 ? 's' : ''}` }))}
          />
        )}
        <TextArea
          label={needsReason ? 'Reason (recorded in the audit log)' : 'Internal note (optional)'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          error={errors.reason || errors.note}
          maxLength={1000}
        />
        {isStatus && ['action_taken', 'rejected', 'closed'].includes(dialog.value) && (
          <TextArea
            label="Message shown to the reporter (optional)"
            value={resolution}
            onChange={(e) => setResolution(e.target.value)}
            maxLength={1000}
            placeholder="e.g. Thanks — we reviewed this profile and took action."
            hint="Keep it general. Never share details about the other member's account."
          />
        )}
        {dialog.type === 'moderate' && <p className="text-xs text-maroon-900/55">This also marks the report as “Action taken”.</p>}
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy} disabled={needsReason && text.trim().length < 5} variant={dialog.type === 'moderate' || dialog.hidden ? 'danger' : 'primary'}>
            Confirm
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function Detail() {
  const { id } = useParams();
  const { can } = useAdmin();
  const [state, setState] = useState({ data: null, error: '' });
  const [dialog, setDialog] = useState(null);
  const [flash, setFlash] = useState('');
  const [note, setNote] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);

  const load = useCallback(() => {
    adminApi
      .get(`/reports/${id}`)
      .then((r) => setState({ data: r.data, error: '' }))
      .catch((err) => setState({ data: null, error: errorMessage(err) }));
  }, [id]);
  useEffect(load, [load]);

  if (state.error) return <ErrorState message={state.error} onRetry={load} />;
  if (!state.data) return <PageLoader />;
  const { report: r, reported, reporter, signals, otherReports, moderationHistory } = state.data;
  const open = ['submitted', 'under_review'].includes(r.status);

  const addNote = async (e) => {
    e.preventDefault();
    setNoteBusy(true);
    try {
      await adminApi.post(`/reports/${r.id}/notes`, { note });
      setNote('');
      load();
    } catch (err) {
      setFlash(errorMessage(err));
    } finally {
      setNoteBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Link to="/admin/reports" className="text-sm font-medium text-maroon-700 hover:underline">
        ← All reports
      </Link>
      {flash && <Alert tone="success">{flash}</Alert>}
      {signals.flagged && (
        <Alert tone="warning" title="Repeated reports">
          {signals.distinctReporters} different members have open reports against this account. Review carefully — reports alone are not proof.
        </Alert>
      )}

      <header className="card flex flex-col gap-4 p-6 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-3xl font-semibold text-maroon-800">{r.reportId}</h1>
            <ReportStatus status={r.status} />
          </div>
          <p className="mt-1 text-lg text-maroon-900">
            {label(r.category)} <span className="text-maroon-900/50">· {r.context === 'photo' ? 'photo report' : 'profile report'}</span>
          </p>
          <p className="text-sm text-maroon-900/55">Submitted {fmtDate(r.createdAt, true)}</p>
        </div>
        <div className="flex flex-wrap gap-2 lg:max-w-md lg:justify-end">
          {r.status === 'submitted' && (
            <Button size="sm" variant="outline" onClick={() => setDialog({ type: 'status', value: 'under_review' })}>
              Start review
            </Button>
          )}
          {open && (
            <>
              <Button size="sm" variant="outline" onClick={() => setDialog({ type: 'status', value: 'rejected' })}>
                Reject (no breach)
              </Button>
              <Button size="sm" variant="outline" onClick={() => setDialog({ type: 'status', value: 'closed' })}>
                Close as invalid
              </Button>
            </>
          )}
          {!open && (
            <Button size="sm" variant="outline" onClick={() => setDialog({ type: 'status', value: 'under_review' })}>
              Reopen
            </Button>
          )}
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <section className="card space-y-4 p-6">
            <h2 className="text-2xl font-semibold text-maroon-800">What the reporter said</h2>
            <p className="rounded-xl bg-sand/50 p-4 whitespace-pre-line text-maroon-900/85">{r.description || <span className="text-maroon-900/45">No description given.</span>}</p>
            {r.photo && (
              <div>
                <p className="mb-2 text-sm font-medium text-maroon-900/70">Reported photo {r.photo.moderationStatus === 'hidden_by_admin' && <span className="text-red-700">(hidden by admin)</span>}</p>
                <div className="flex items-end gap-4">
                  <img src={r.photo.url} alt="Reported member photo" className="aspect-[4/5] w-44 rounded-xl object-cover" />
                  <Button
                    size="sm"
                    variant={r.photo.moderationStatus === 'hidden_by_admin' ? 'outline' : 'danger-outline'}
                    onClick={() => setDialog({ type: 'photo', photoId: r.photo.id, hidden: r.photo.moderationStatus !== 'hidden_by_admin' })}
                  >
                    {r.photo.moderationStatus === 'hidden_by_admin' ? 'Restore photo' : 'Hide photo'}
                  </Button>
                </div>
              </div>
            )}
            {r.evidence.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-medium text-maroon-900/70">Screenshots from the reporter</p>
                <div className="flex flex-wrap gap-3">
                  {r.evidence.map((ev, i) => (
                    <a key={ev.id} href={ev.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl ring-1 ring-maroon-900/10 hover:ring-gold-400">
                      <img src={ev.url} alt={`Evidence screenshot ${i + 1}`} className="h-40 w-auto object-cover" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="card space-y-4 p-6">
            <h2 className="text-2xl font-semibold text-maroon-800">Internal notes</h2>
            {r.notes.length ? (
              <ul className="space-y-3">
                {r.notes.map((n, i) => (
                  <li key={i} className="rounded-xl bg-sand/40 p-3 text-sm">
                    <p className="whitespace-pre-line text-maroon-900/85">{n.note}</p>
                    <p className="mt-1 text-xs text-maroon-900/45">
                      {n.adminName} · {fmtDate(n.at, true)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-maroon-900/55">No notes yet. Notes are never shown to members.</p>
            )}
            <form onSubmit={addNote} className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <TextArea label="Add a note" value={note} onChange={(e) => setNote(e.target.value)} className="flex-1" maxLength={2000} />
              <Button type="submit" loading={noteBusy} disabled={note.trim().length < 2}>
                Add note
              </Button>
            </form>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="card space-y-3 p-6">
            <h2 className="text-xl font-semibold text-maroon-800">Reported member</h2>
            {reported ? (
              <>
                <div>
                  <Link to={`/admin/users/${reported.id}`} className="text-lg font-medium text-maroon-700 hover:underline">
                    {reported.fullName}
                  </Link>
                  <p className="flex items-center gap-2 text-sm text-maroon-900/55">
                    <span className="font-mono">{reported.profileCode}</span> <StatusBadge status={reported.status} />
                  </p>
                  <p className="text-xs text-maroon-900/45">
                    {label(reported.gender)} · {reported.age} yrs · joined {fmtDate(reported.joinedAt)}
                  </p>
                  {reported.badges && <VerificationBadges badges={reported.badges} className="mt-2" />}
                </div>
                <p className="text-sm text-maroon-900/65">
                  {signals.openReportsAgainst} open report{signals.openReportsAgainst === 1 ? '' : 's'} from {signals.distinctReporters} member{signals.distinctReporters === 1 ? '' : 's'}
                </p>
                {reported.status !== 'deleted' && (
                  <div className="flex flex-wrap gap-2 border-t border-maroon-900/8 pt-3">
                    {Object.entries(MOD_ACTIONS)
                      .filter(([, a]) => can(a.perm))
                      .map(([k, a]) => (
                        <Button key={k} size="sm" variant={k === 'ban' ? 'danger' : k === 'suspend' ? 'danger-outline' : 'outline'} onClick={() => setDialog({ type: 'moderate', value: k })}>
                          {a.label}
                        </Button>
                      ))}
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-maroon-900/55">This member no longer exists.</p>
            )}
          </section>

          <section className="card space-y-2 p-6 text-sm">
            <h2 className="text-xl font-semibold text-maroon-800">Reporter</h2>
            {reporter ? (
              <p>
                <Link to={`/admin/users/${reporter.id}`} className="font-medium text-maroon-700 hover:underline">
                  {reporter.fullName}
                </Link>{' '}
                <span className="text-maroon-900/50">· joined {fmtDate(reporter.joinedAt)}</span>
              </p>
            ) : (
              <p className="text-maroon-900/55">Reporter account deleted.</p>
            )}
            <p className="text-xs text-maroon-900/50">The reported member is never told who reported them.</p>
          </section>

          <section className="card p-6">
            <h2 className="mb-3 text-xl font-semibold text-maroon-800">Other reports on this member</h2>
            {otherReports.length ? (
              <ul className="space-y-2 text-sm">
                {otherReports.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-2">
                    <Link to={`/admin/reports/${o.id}`} className="font-mono text-xs text-maroon-700 hover:underline">
                      {o.reportId}
                    </Link>
                    <span className="truncate text-maroon-900/70">{label(o.category)}</span>
                    <ReportStatus status={o.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-maroon-900/55">None.</p>
            )}
            {moderationHistory.length > 0 && (
              <>
                <h3 className="mt-5 mb-2 text-sm font-semibold text-maroon-800">Past moderation</h3>
                <ul className="space-y-1 text-xs text-maroon-900/70">
                  {moderationHistory.map((h, i) => (
                    <li key={i}>
                      <strong className="capitalize">{h.action}</strong> — {h.reason} <span className="text-maroon-900/45">({h.admin}, {fmtDate(h.createdAt)})</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </aside>
      </div>

      {dialog && (
        <ActionDialog
          dialog={dialog}
          report={{ id: r.id, reportedId: reported?.id, reportedName: reported?.fullName }}
          onClose={() => setDialog(null)}
          onDone={(msg) => {
            setDialog(null);
            setFlash(msg);
            load();
          }}
        />
      )}
    </div>
  );
}

export default function AdminReportDetail() {
  return (
    <RequirePermission perm="reports:manage">
      <Detail />
    </RequirePermission>
  );
}
