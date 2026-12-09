import { cx } from './ui';

/**
 * Each badge reflects exactly one completed check. They are deliberately distinct and never merged:
 * a verified mobile number says nothing about identity, and an uploaded photo is not a selfie check.
 */
const BADGES = [
  { key: 'identity', label: 'ID verified', desc: 'Identity confirmed through an authorised KYC provider', cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200', icon: 'M12 2l7 3v6c0 4.4-3 8.4-7 9.9C8 19.4 5 15.4 5 11V5l7-3zm-1.2 12.6l5-5-1.4-1.4-3.6 3.6-1.6-1.6-1.4 1.4 3 3z' },
  { key: 'selfie', label: 'Selfie verified', desc: 'Live selfie passed a provider liveness check', cls: 'bg-sky-50 text-sky-800 ring-sky-200', icon: 'M12 12a4 4 0 100-8 4 4 0 000 8zm0 2c-4 0-8 2-8 5v1h16v-1c0-3-4-5-8-5z' },
  { key: 'mobile', label: 'Mobile verified', desc: 'Mobile number confirmed by one-time code', cls: 'bg-gold-50 text-gold-700 ring-gold-200', icon: 'M8 2h8a2 2 0 012 2v16a2 2 0 01-2 2H8a2 2 0 01-2-2V4a2 2 0 012-2zm4 17a1 1 0 100-2 1 1 0 000 2z' },
  { key: 'email', label: 'Email verified', desc: 'Email address confirmed by one-time code', cls: 'bg-gold-50 text-gold-700 ring-gold-200', icon: 'M3 5h18v14H3V5zm2 2v.5l7 4.5 7-4.5V7H5z' },
];

export function VerificationBadges({ badges = {}, compact = false, className }) {
  const shown = BADGES.filter((b) => badges[b.key]);
  if (!shown.length) return null;
  return (
    <ul className={cx('flex flex-wrap gap-1.5', className)} aria-label="Verification badges">
      {shown.map((b) => (
        <li key={b.key} title={b.desc} className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1', b.cls)}>
          <svg viewBox="0 0 24 24" className="size-3.5 fill-current" aria-hidden="true">
            <path d={b.icon} />
          </svg>
          {compact ? <span className="sr-only">{b.label}</span> : b.label}
          {compact && <span aria-hidden="true">{b.label.split(' ')[0]}</span>}
        </li>
      ))}
    </ul>
  );
}
