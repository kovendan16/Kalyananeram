import { cx } from './ui';

/** "(3)" next to a tab label; red when there are new items the member hasn't seen. */
export function TabCount({ total = 0, fresh = 0, active }) {
  if (fresh > 0) {
    return (
      <span className="ml-1.5 inline-grid h-5 min-w-5 place-items-center rounded-full bg-gold-400 px-1 text-[11px] font-bold text-maroon-900 shadow-sm" aria-label={`${fresh} new`}>
        {fresh > 99 ? '99+' : fresh}
      </span>
    );
  }
  if (!total) return null;
  return <span className={cx('ml-1.5 rounded-full px-1.5 text-xs font-semibold', active ? 'bg-gold-100 text-maroon-800' : 'bg-gold-100 text-maroon-700 ring-1 ring-gold-300')}>{total}</span>;
}
