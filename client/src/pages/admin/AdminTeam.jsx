import { useCallback, useEffect, useState } from 'react';
import adminApi from '../../lib/adminApi';
import { errorMessage, fieldErrors } from '../../lib/api';
import { useAdmin } from '../../context/AdminAuthContext';
import { PageHeader, RequirePermission, StatusBadge, fmtDate } from '../../components/admin/AdminLayout';
import { Alert, Button, ErrorState, Modal, PageLoader, PasswordInput, SelectInput, TextInput } from '../../components/ui';

const PERM_LABELS = {
  'dashboard:view': 'View dashboard',
  'users:view': 'View members',
  'users:contact:view': 'See full contact details',
  'users:moderate': 'Warn / restrict / suspend',
  'users:ban': 'Ban / unban',
  'users:delete': 'Delete accounts',
  'users:reset_password': 'Reset member passwords',
  'users:create': 'Create member accounts',
  'users:edit': 'Edit member details (name, contact, location)',
  'verifications:review': 'Review verifications',
  'reports:manage': 'Manage reports',
  'admins:manage': 'Manage admin team',
  'audit:view': 'View audit log',
};

function CreateAdmin({ roles, onClose, onCreated }) {
  const [v, setV] = useState({ name: '', email: '', role: 'moderator', password: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const bind = (k) => ({ value: v[k], onChange: (e) => setV({ ...v, [k]: e.target.value }), error: errors[k] });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setError('');
    try {
      await adminApi.post('/admins', v);
      onCreated(`${v.name} was added as ${roles.find((r) => r.key === v.role)?.label}.`);
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open title="Add an admin" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <TextInput label="Name" {...bind('name')} />
        <TextInput label="Work email" type="email" {...bind('email')} />
        <SelectInput label="Role" options={roles.map((r) => ({ value: r.key, label: r.label }))} placeholder="Choose a role" {...bind('role')} />
        <PasswordInput label="Temporary password" autoComplete="new-password" hint="At least 12 characters. Share it securely." {...bind('password')} />
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Add admin
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function Team() {
  const { admin: me } = useAdmin();
  const [state, setState] = useState({ data: null, error: '' });
  const [creating, setCreating] = useState(false);
  const [flash, setFlash] = useState({ tone: '', text: '' });

  const load = useCallback(() => {
    adminApi
      .get('/admins')
      .then((r) => setState({ data: r.data, error: '' }))
      .catch((err) => setState({ data: null, error: errorMessage(err) }));
  }, []);
  useEffect(load, [load]);

  const update = async (a, body, text) => {
    setFlash({});
    try {
      await adminApi.patch(`/admins/${a.id}`, body);
      setFlash({ tone: 'success', text });
      load();
    } catch (err) {
      setFlash({ tone: 'error', text: errorMessage(err) });
    }
  };

  if (state.error) return <ErrorState message={state.error} onRetry={load} />;
  if (!state.data) return <PageLoader />;
  const { items, roles } = state.data;

  return (
    <div className="space-y-6">
      <PageHeader title="Admin team" subtitle="Every change here is recorded in the audit log." actions={<Button onClick={() => setCreating(true)}>+ Add admin</Button>} />
      {flash.text && <Alert tone={flash.tone}>{flash.text}</Alert>}

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-maroon-900/10 text-xs tracking-wide text-maroon-900/50 uppercase">
            <tr>
              <th className="px-4 py-3 font-medium">Admin</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Last login</th>
              <th className="px-4 py-3 font-medium">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((a) => {
              const self = a.id === me.id;
              return (
                <tr key={a.id} className="border-b border-maroon-900/5">
                  <td className="px-4 py-3">
                    <p className="font-medium text-maroon-800">
                      {a.name} {self && <span className="text-xs font-normal text-maroon-900/50">(you)</span>}
                    </p>
                    <p className="text-xs text-maroon-900/55">{a.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <label className="sr-only" htmlFor={`role-${a.id}`}>
                      Role for {a.name}
                    </label>
                    <select
                      id={`role-${a.id}`}
                      className="input w-52 py-1.5 text-sm"
                      value={a.role}
                      disabled={self}
                      onChange={(e) => update(a, { role: e.target.value }, `${a.name} is now ${roles.find((r) => r.key === e.target.value)?.label}.`)}
                    >
                      {roles.map((r) => (
                        <option key={r.key} value={r.key}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={a.status} />
                  </td>
                  <td className="px-4 py-3 text-xs text-maroon-900/65">{fmtDate(a.lastLoginAt, true)}</td>
                  <td className="px-4 py-3 text-right">
                    {!self &&
                      (a.status === 'active' ? (
                        <Button size="sm" variant="danger-outline" onClick={() => update(a, { status: 'disabled' }, `${a.name} was disabled and signed out.`)}>
                          Disable
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" onClick={() => update(a, { status: 'active' }, `${a.name} was re-enabled.`)}>
                          Enable
                        </Button>
                      ))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <section className="card overflow-x-auto p-6">
        <h2 className="mb-4 text-2xl font-semibold text-maroon-800">What each role can do</h2>
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="text-xs text-maroon-900/50">
              <th className="py-2 font-medium">Permission</th>
              {roles.map((r) => (
                <th key={r.key} className="py-2 text-center font-medium">
                  {r.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(PERM_LABELS).map(([perm, l]) => (
              <tr key={perm} className="border-t border-maroon-900/5">
                <td className="py-2 text-maroon-900/80">{l}</td>
                {roles.map((r) => (
                  <td key={r.key} className="py-2 text-center">
                    {r.permissions.includes(perm) ? <span className="text-emerald-700" aria-label="Allowed">✓</span> : <span className="text-maroon-900/20" aria-label="Not allowed">—</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {creating && (
        <CreateAdmin
          roles={roles}
          onClose={() => setCreating(false)}
          onCreated={(text) => {
            setCreating(false);
            setFlash({ tone: 'success', text });
            load();
          }}
        />
      )}
    </div>
  );
}

export default function AdminTeam() {
  return (
    <RequirePermission perm="admins:manage">
      <Team />
    </RequirePermission>
  );
}
