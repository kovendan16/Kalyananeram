import { useEffect, useState } from 'react';
import { disablePush, enablePush, pushState } from '../lib/push';
import { cx } from './ui';

/** Turns system pop-up notifications on/off for THIS browser/device. */
export function usePush() {
  const [state, setState] = useState('loading');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    pushState().then(setState).catch(() => setState('unsupported'));
  }, []);
  const run = async (fn) => {
    setBusy(true);
    setError('');
    try {
      setState(await fn());
    } catch (err) {
      setError(err.message);
      setState(await pushState().catch(() => 'off'));
    } finally {
      setBusy(false);
    }
  };
  return { state, error, busy, enable: () => run(enablePush), disable: () => run(disablePush) };
}

/** Compact call-to-action for the bell dropdown. Hidden once enabled or unsupported. */
export function PushPrompt() {
  const { state, error, busy, enable } = usePush();
  if (state === 'on' || state === 'unsupported' || state === 'loading') return null;
  return (
    <div className="border-b border-gold-200/70 bg-gold-50/70 px-4 py-3 text-sm">
      {state === 'denied' ? (
        <p className="text-maroon-900/70">🔕 Pop-up notifications are blocked. Click the 🔒 in the address bar → <strong>Notifications → Allow</strong>.</p>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <p className="text-maroon-900/75">Get pop-up alerts on this device, even when the site is closed.</p>
          <button type="button" onClick={enable} disabled={busy} className="shrink-0 rounded-lg bg-maroon-600 px-3 py-1.5 font-semibold text-white hover:bg-maroon-700 disabled:opacity-60">
            {busy ? '…' : 'Turn on'}
          </button>
        </div>
      )}
      {error && <p className="mt-1 text-red-700">{error}</p>}
    </div>
  );
}

/** Full control for Settings. */
export function PushSettingsRow() {
  const { state, error, busy, enable, disable } = usePush();
  const label = { on: 'On for this device', off: 'Off for this device', denied: 'Blocked in browser settings', unsupported: 'Not supported in this browser', loading: '…' }[state];
  return (
    <div className="rounded-xl p-4 ring-1 ring-maroon-900/10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium text-maroon-900">Pop-up notifications on this device</p>
          <p className="text-sm text-maroon-900/60">System pop-ups for new interests, accepted interests and shortlists — even when Kalyana Neram is closed.</p>
          <p className={cx('mt-1 text-sm font-medium', state === 'on' ? 'text-emerald-700' : 'text-maroon-900/55')}>{label}</p>
        </div>
        {state === 'on' ? (
          <button type="button" onClick={disable} disabled={busy} className="rounded-xl border border-maroon-600/40 px-4 py-2 text-sm font-medium text-maroon-700 hover:bg-maroon-50 disabled:opacity-60">
            Turn off
          </button>
        ) : state === 'off' ? (
          <button type="button" onClick={enable} disabled={busy} className="rounded-xl bg-maroon-600 px-4 py-2 text-sm font-semibold text-white hover:bg-maroon-700 disabled:opacity-60">
            {busy ? 'Turning on…' : 'Turn on'}
          </button>
        ) : null}
      </div>
      {state === 'denied' && <p className="mt-2 text-sm text-maroon-900/65">Click the 🔒 next to the address bar → Notifications → Allow, then reload this page.</p>}
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
