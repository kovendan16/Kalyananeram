/**
 * Brand mark: the Kalyana Neram emblem (temple gopuram, couple, swoosh) from the official logo artwork,
 * served as /logo-mark.png with a transparent background.
 * `light` = for dark/maroon backgrounds: the emblem sits on a small cream badge so the couple stays visible.
 */
export function LogoMark({ className = 'size-10', light = false }) {
  if (light) {
    return (
      <span className={`inline-grid shrink-0 place-items-center rounded-full bg-[#FDF7F1] p-1 ring-1 ring-gold-300/60 ${className}`} aria-hidden="true">
        <img src="/logo-mark.png" alt="" className="h-full w-full object-contain" />
      </span>
    );
  }
  return <img src="/logo-mark.png" alt="" aria-hidden="true" className={`shrink-0 object-contain ${className}`} />;
}

export function Logo({ light = false, size = 'md' }) {
  const s = size === 'lg' ? { mark: 'size-20', text: 'text-4xl' } : { mark: 'size-12', text: 'text-[1.65rem]' };
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark className={s.mark} light={light} />
      <span className={`font-display leading-none font-bold ${s.text} ${light ? 'text-cream' : 'text-maroon-600'}`}>KalyanaNeram</span>
    </span>
  );
}
