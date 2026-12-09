import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errorMessage, fieldErrors } from '../lib/api';
import { useOptions } from '../context/OptionsContext';
import { label } from '../lib/format';
import { Alert, Button, Modal, SelectInput, TextArea } from './ui';

const CATEGORIES = [
  'fake_profile', 'impersonation', 'incorrect_identity', 'stolen_photos', 'inappropriate_photos', 'harassment',
  'fraud_scam', 'suspicious_behaviour', 'underage', 'spam', 'other',
];
const PHOTO_CATEGORIES = ['stolen_photos', 'inappropriate_photos', 'impersonation', 'fake_profile', 'underage', 'other'];
const MAX_FILES = 3;
const MAX_BYTES = 5 * 1024 * 1024;

/** Report a profile or a specific photo. The reported member is never told who reported them. */
export function ReportModal({ open, onClose, profileCode, name, photoId }) {
  useOptions();
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const fileRef = useRef(null);

  const reset = () => {
    setCategory('');
    setDescription('');
    setFiles([]);
    setErrors({});
    setError('');
    setDone(null);
  };
  const close = () => {
    reset();
    onClose();
  };
  const addFiles = (list) => {
    setError('');
    const picked = [...list].filter((f) => ['image/jpeg', 'image/png', 'image/webp'].includes(f.type));
    if (picked.some((f) => f.size > MAX_BYTES)) return setError('Each screenshot must be 5 MB or smaller.');
    setFiles((cur) => [...cur, ...picked].slice(0, MAX_FILES));
    return undefined;
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return; // guards against double submission
    setBusy(true);
    setErrors({});
    setError('');
    try {
      const fd = new FormData();
      fd.append('profileCode', profileCode);
      fd.append('category', category);
      fd.append('context', photoId ? 'photo' : 'profile');
      if (photoId) fd.append('photoId', photoId);
      if (description) fd.append('description', description);
      files.forEach((f) => fd.append('evidence', f));
      const { data } = await api.post('/reports', fd);
      setDone({ reportId: data.report.reportId });
    } catch (err) {
      const existing = err.response?.data?.error?.details?.reportId;
      if (existing) setDone({ reportId: existing, duplicate: true });
      else {
        setErrors(fieldErrors(err));
        setError(errorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} title={photoId ? 'Report this photo' : `Report ${name}`} onClose={close}>
      {done ? (
        <div className="space-y-4">
          <Alert tone={done.duplicate ? 'info' : 'success'} title={done.duplicate ? 'Already reported' : 'Thank you — report received'}>
            Your report ID is <strong className="font-mono">{done.reportId}</strong>.{' '}
            {done.duplicate ? 'You already reported this, and our team is reviewing it.' : 'Our safety team reviews every report. You can follow its status any time.'}
          </Alert>
          <p className="text-sm text-maroon-900/60">{name} will not be told who reported them. If you feel unsafe, you can also stop interacting with this member.</p>
          <div className="flex justify-end gap-2">
            <Link to="/reports" className="rounded-xl px-4 py-2.5 text-sm font-medium text-maroon-700 hover:bg-maroon-50">
              My reports
            </Link>
            <Button onClick={close}>Done</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-maroon-900/65">Reports are confidential. A human moderator reviews every report before any action is taken.</p>
          <SelectInput
            label="Reason"
            required
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            options={(photoId ? PHOTO_CATEGORIES : CATEGORIES).map((c) => ({ value: c, label: label(c) }))}
            placeholder="Choose a reason…"
            error={errors.category}
          />
          <TextArea
            label="What happened? (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
            placeholder="Share any details that help us review — dates, what was said, links…"
            error={errors.description}
          />
          <div className="space-y-2">
            <p className="text-sm font-medium text-maroon-900/80">Screenshots (optional, up to {MAX_FILES})</p>
            {files.length > 0 && (
              <ul className="space-y-1 text-sm">
                {files.map((f, i) => (
                  <li key={`${f.name}-${i}`} className="flex items-center justify-between rounded-lg bg-sand/60 px-3 py-1.5">
                    <span className="truncate">{f.name}</span>
                    <button type="button" className="text-maroon-700" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}>
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {files.length < MAX_FILES && (
              <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
                Attach screenshot
              </Button>
            )}
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => (addFiles(e.target.files), (e.target.value = ''))} />
          </div>
          {error && <Alert>{error}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={busy} disabled={!category}>
              Submit report
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
