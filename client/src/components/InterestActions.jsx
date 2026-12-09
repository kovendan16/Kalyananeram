import { useState } from 'react';
import api, { errorMessage } from '../lib/api';
import { Button } from './ui';

/** Pretty Indian mobile: +91 98765 43210 */
export const formatMobile = (m = '') => (m.startsWith('+91') && m.length === 13 ? `+91 ${m.slice(3, 8)} ${m.slice(8)}` : m);

/** Records the call tap for activity reports (best-effort; never blocks dialling). */
export const logCall = (code) => code && api.post(`/contacts/${code}/call`).catch(() => {});

export function CallButton({ mobile, code, size = 'md' }) {
  if (!mobile) return null;
  return (
    <a
      href={`tel:${mobile}`}
      onClick={() => logCall(code)}
      className={`inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 font-semibold text-white shadow-sm transition hover:bg-emerald-700 ${size === 'sm' ? 'px-3 py-1.5 text-sm' : 'px-5 py-2.5'}`}
    >
      <svg viewBox="0 0 24 24" className="size-4 fill-current" aria-hidden="true">
        <path d="M6.6 10.8a15.1 15.1 0 006.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 013 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z" />
      </svg>
      Call {formatMobile(mobile)}
    </a>
  );
}

/**
 * Send Interest → (they accept) → Connected: mobile number + Call button.
 * `interest` = { state: none | sent | received | connected | declined, id? } from the profile API.
 */
export function InterestActions({ code, interest: initial, contact, name, onChange }) {
  const [interest, setInterest] = useState(initial || { state: 'none' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn) => {
    setBusy(true);
    setError('');
    try {
      const { data } = await fn();
      setInterest(data);
      onChange?.(data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const first = name?.split(' ')[0] || 'They';

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {interest.state === 'none' && (
          <Button loading={busy} onClick={() => run(() => api.post(`/interests/to/${code}`, {}))}>
            💌 Send Interest
          </Button>
        )}
        {interest.state === 'sent' && (
          <>
            <span className="rounded-xl bg-gold-100 px-4 py-2 text-sm font-medium text-maroon-800">✓ Interest sent — waiting for {first}</span>
            <Button variant="ghost" size="sm" loading={busy} onClick={() => run(() => api.post(`/interests/${interest.id}/withdraw`))}>
              Withdraw
            </Button>
          </>
        )}
        {interest.state === 'received' && (
          <>
            <span className="text-sm font-medium text-maroon-800">{first} sent you an interest.</span>
            <Button loading={busy} onClick={() => run(() => api.post(`/interests/${interest.id}/respond`, { action: 'accept' }))}>
              Accept
            </Button>
            <Button variant="outline" loading={busy} onClick={() => run(() => api.post(`/interests/${interest.id}/respond`, { action: 'decline' }))}>
              Decline
            </Button>
          </>
        )}
        {interest.state === 'connected' && (
          <>
            <span className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-200">✓ Connected</span>
            {contact?.mobile ? <CallButton mobile={contact.mobile} code={code} /> : <span className="text-sm text-maroon-900/60">Refresh to see contact details.</span>}
          </>
        )}
        {interest.state === 'declined' && <span className="rounded-xl bg-sand px-4 py-2 text-sm text-maroon-900/60">Interest declined</span>}
      </div>
      <p className="text-xs text-maroon-900/50">
        {interest.state === 'connected'
          ? 'You both agreed to connect, so your mobile numbers are shared with each other.'
          : interest.state === 'received'
            ? 'Accepting shares your mobile numbers with each other.'
            : 'Mobile numbers are shared only after an interest is accepted.'}
      </p>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
