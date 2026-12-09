import { cx } from './ui';

/**
 * Manual verification by the Kalyana Neram team, in three colours:
 *  yellow = checking in progress · blue = contact, photo & details verified · green = marriage consent verified.
 */
export const STAGES = {
  in_progress: {
    label: 'Verification in progress',
    short: 'In progress',
    desc: 'Our team has started verifying this profile.',
    cls: 'bg-amber-50 text-amber-800 ring-amber-300',
    solid: 'bg-amber-400 text-amber-950',
    icon: 'M12 2a10 10 0 100 20 10 10 0 000-20zm1 5h-2v6l5 3 1-1.7-4-2.3V7z',
  },
  details_verified: {
    label: 'Details verified',
    short: 'Verified',
    desc: 'Our team verified the contact number, photos and profile details.',
    cls: 'bg-sky-50 text-sky-800 ring-sky-300',
    solid: 'bg-sky-600 text-white',
    icon: 'M12 2l7 3v6c0 4.4-3 8.4-7 9.9C8 19.4 5 15.4 5 11V5l7-3zm-1.2 12.6l5-5-1.4-1.4-3.6 3.6-1.6-1.6-1.4 1.4 3 3z',
  },
  consent_verified: {
    label: 'Marriage consent verified',
    short: 'Fully verified',
    desc: 'Details verified, and the bride/groom personally confirmed they are looking to marry.',
    cls: 'bg-emerald-50 text-emerald-800 ring-emerald-300',
    solid: 'bg-emerald-600 text-white',
    icon: 'M12 2l7 3v6c0 4.4-3 8.4-7 9.9C8 19.4 5 15.4 5 11V5l7-3zm-1.2 12.6l5-5-1.4-1.4-3.6 3.6-1.6-1.6-1.4 1.4 3 3z',
  },
};

/** Members always see at least the yellow badge: every profile starts as "verification in progress". */
export const shownStage = (stage) => (STAGES[stage] ? stage : 'in_progress');

/** Pill badge. `variant="solid"` for use on top of photos. Renders nothing for unverified profiles. */
export function VerificationStageBadge({ stage, variant = 'soft', compact = false, className }) {
  const s = STAGES[stage];
  if (!s) return null;
  return (
    <span title={s.desc} className={cx('inline-flex items-center gap-1 rounded-full font-semibold whitespace-nowrap', variant === 'solid' ? cx(s.solid, 'px-2.5 py-1 text-xs shadow') : cx(s.cls, 'px-2 py-0.5 text-xs ring-1'), className)}>
      <svg viewBox="0 0 24 24" className="size-3.5 fill-current" aria-hidden="true">
        <path d={s.icon} />
      </svg>
      {compact ? s.short : s.label}
    </span>
  );
}

/** The three steps, for explaining the colours (profile page, admin). */
export function VerificationSteps({ stage }) {
  const order = ['in_progress', 'details_verified', 'consent_verified'];
  const reached = order.indexOf(stage);
  return (
    <ol className="flex flex-wrap items-center gap-2 text-xs">
      {order.map((k, i) => (
        <li key={k} className="flex items-center gap-2">
          <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ring-1', i <= reached ? STAGES[k].cls : 'bg-white text-maroon-900/40 ring-maroon-900/10')} title={STAGES[k].desc}>
            {i <= reached ? '✓' : i + 1} {STAGES[k].label}
          </span>
          {i < order.length - 1 && <span className="text-maroon-900/30" aria-hidden="true">→</span>}
        </li>
      ))}
    </ol>
  );
}
