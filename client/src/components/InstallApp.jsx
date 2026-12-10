import { useEffect, useState } from 'react';
import { canPrompt, isIos, isStandalone, promptInstall, subscribe } from '../lib/pwa';
import { Button, Modal, cx } from './ui';

function useInstallState() {
  const [, force] = useState(0);
  useEffect(() => subscribe(() => force((n) => n + 1)), []);
  if (isStandalone()) return 'installed';
  if (canPrompt()) return 'prompt';
  if (isIos()) return 'ios';
  return 'none'; // browser doesn't offer install (or already installed in another way)
}

const PhoneIcon = () => (
  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <rect x="6" y="2" width="12" height="20" rx="2.5" />
    <path d="M12 7v7m0 0l-3-3m3 3l3-3M10 18h4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** "Install app" button. Hidden when installed or when the browser can't install. */
export function InstallAppButton({ className, variant = 'outline', label = 'Install app' }) {
  const state = useInstallState();
  const [iosHelp, setIosHelp] = useState(false);
  if (state === 'installed' || state === 'none') return null;
  return (
    <>
      <button
        type="button"
        onClick={() => (state === 'prompt' ? promptInstall() : setIosHelp(true))}
        className={cx(
          // a caller's "hidden md:inline-flex" must win, so only add the default display when none is given
          /(^|\s)hidden(\s|$)/.test(className || '') ? '' : 'inline-flex',
          'shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-[15px] font-medium whitespace-nowrap transition',
          variant === 'solid' ? 'bg-gold-400 text-maroon-900 shadow-sm hover:bg-gold-300' : 'border border-gold-400 text-maroon-700 hover:bg-gold-50',
          className
        )}
      >
        <PhoneIcon /> {label}
      </button>
      <Modal open={iosHelp} title="Install on iPhone / iPad" onClose={() => setIosHelp(false)}>
        <ol className="list-decimal space-y-2 pl-5 text-maroon-900/80">
          <li>
            Open this site in <strong>Safari</strong>.
          </li>
          <li>
            Tap the <strong>Share</strong> button{' '}
            <span aria-hidden="true" className="inline-block rounded border border-maroon-900/20 px-1">
              ⬆
            </span>{' '}
            at the bottom of the screen.
          </li>
          <li>
            Choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
          </li>
        </ol>
        <p className="mt-3 text-sm text-maroon-900/60">Kalyana Neram will open like an app from your home screen.</p>
        <div className="mt-4 flex justify-end">
          <Button onClick={() => setIosHelp(false)}>Got it</Button>
        </div>
      </Modal>
    </>
  );
}

/** Dismissible banner for phones: invites members to install once. */
export function InstallBanner() {
  const state = useInstallState();
  const [hidden, setHidden] = useState(() => localStorage.getItem('kn_install_dismissed') === '1');
  if (hidden || state === 'installed' || state === 'none') return null;
  const dismiss = () => {
    localStorage.setItem('kn_install_dismissed', '1');
    setHidden(true);
  };
  return (
    <div className="flex items-center gap-3 bg-maroon-600 px-4 py-2.5 text-sm text-cream sm:hidden" role="region" aria-label="Install the app">
      <img src="/icons/icon-192.png" alt="" className="size-9 rounded-lg" />
      <span className="flex-1 leading-snug">
        <strong className="block text-white">Get the Kalyana Neram app</strong>
        Faster, full-screen, on your home screen.
      </span>
      <InstallAppButton variant="solid" label="Install" className="px-3 py-1.5 text-sm" />
      <button type="button" onClick={dismiss} aria-label="Dismiss" className="p-1 text-cream/70 hover:text-white">
        ✕
      </button>
    </div>
  );
}
