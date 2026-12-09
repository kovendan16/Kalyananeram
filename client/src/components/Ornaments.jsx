import { cx } from './ui';

/* Shared decorative ornaments for the Kalyana Neram theme (home page, dashboard). */

/** Lotus divider: hairline · diamond · lotus · diamond · hairline. */
export function Lotus({ className = '', light = false }) {
  return (
    <div className={cx('flex items-center justify-center gap-2.5', light ? 'text-gold-300' : 'text-gold-400', className)} aria-hidden="true">
      <span className="h-px w-28 bg-gradient-to-r from-transparent to-current sm:w-32" />
      <span className="size-1.5 rotate-45 bg-current" />
      <svg viewBox="0 0 48 26" className="h-8 w-14" fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M24 2c3.4 4.4 3.4 11 0 18.5C20.6 13 20.6 6.4 24 2z" />
        <path d="M24 20.5c-3.4-6-9-8.6-15-7.4 2.4 5 8 7.4 15 7.4zM24 20.5c3.4-6 9-8.6 15-7.4-2.4 5-8 7.4-15 7.4z" />
        <path d="M24 20.5c-5-4.6-10.6-6-16.5-5M24 20.5c5-4.6 10.6-6 16.5-5M8 23.5h32" />
      </svg>
      <span className="size-1.5 rotate-45 bg-current" />
      <span className="h-px w-28 bg-gradient-to-l from-transparent to-current sm:w-32" />
    </div>
  );
}

/** Large line-art flower. */
export function Flower({ className, petals = 10 }) {
  return (
    <svg viewBox="-60 -60 120 120" className={className} fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
      {Array.from({ length: petals }, (_, k) => (
        <path key={k} d="M0 -8 C12 -22 12 -40 0 -54 C-12 -40 -12 -22 0 -8Z" transform={`rotate(${(360 / petals) * k})`} />
      ))}
      {Array.from({ length: petals }, (_, k) => (
        <path key={`i${k}`} d="M0 -8 C5 -16 5 -24 0 -30 C-5 -24 -5 -16 0 -8Z" transform={`rotate(${(360 / petals) * k + 180 / petals})`} />
      ))}
      <circle r="7" />
      {Array.from({ length: 8 }, (_, k) => (
        <circle key={`d${k}`} r="1.4" cx={Math.cos((k * Math.PI) / 4) * 12} cy={Math.sin((k * Math.PI) / 4) * 12} fill="currentColor" />
      ))}
    </svg>
  );
}

/** Line-art leaf sprig. */
export function LeafSprig({ className }) {
  return (
    <svg viewBox="0 0 120 220" className={className} fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
      <path d="M20 215 C40 160 60 110 100 10" />
      {[
        [34, 175, -30],
        [48, 140, -20],
        [62, 105, -12],
        [78, 70, -5],
        [90, 38, 0],
      ].map(([x, y, r], i) => (
        <g key={i}>
          <path d={`M${x} ${y} c18 -4 30 -18 34 -34 c-18 4 -30 16 -34 34z`} transform={`rotate(${r} ${x} ${y})`} />
          <path d={`M${x} ${y} c-20 -2 -34 -14 -40 -30 c20 2 34 14 40 30z`} transform={`rotate(${r} ${x} ${y})`} />
        </g>
      ))}
    </svg>
  );
}

/** Zodiac wheel (Horoscope card). */
export function ZodiacWheel({ className }) {
  return (
    <svg viewBox="-50 -50 100 100" className={className} fill="none" stroke="currentColor" strokeWidth="1.1" aria-hidden="true">
      <circle r="46" />
      <circle r="38" />
      <circle r="22" />
      <circle r="9" />
      {Array.from({ length: 12 }, (_, k) => {
        const a = (k * Math.PI) / 6;
        return <line key={k} x1={Math.cos(a) * 22} y1={Math.sin(a) * 22} x2={Math.cos(a) * 46} y2={Math.sin(a) * 46} />;
      })}
      {Array.from({ length: 12 }, (_, k) => {
        const a = (k * Math.PI) / 6 + Math.PI / 12;
        return <circle key={`s${k}`} cx={Math.cos(a) * 30} cy={Math.sin(a) * 30} r="2.6" />;
      })}
      {Array.from({ length: 8 }, (_, k) => {
        const a = (k * Math.PI) / 4;
        return <line key={`r${k}`} x1={Math.cos(a) * 9} y1={Math.sin(a) * 9} x2={Math.cos(a) * 15} y2={Math.sin(a) * 15} />;
      })}
    </svg>
  );
}

/** Rolled scroll with a chart. */
export function Scroll({ className }) {
  return (
    <svg viewBox="0 0 90 110" className={className} aria-hidden="true">
      <rect x="14" y="12" width="62" height="86" rx="3" fill="#F4E3BE" stroke="#C8A04B" strokeWidth="1.5" />
      <rect x="6" y="6" width="78" height="12" rx="6" fill="#E9D49B" stroke="#C8A04B" strokeWidth="1.5" />
      <rect x="6" y="92" width="78" height="12" rx="6" fill="#E9D49B" stroke="#C8A04B" strokeWidth="1.5" />
      <g stroke="#AD8535" strokeWidth="1" fill="none">
        <rect x="26" y="32" width="38" height="38" />
        <path d="M26 32 L64 70 M64 32 L26 70 M45 32 L26 51 L45 70 L64 51 Z" />
      </g>
    </svg>
  );
}
