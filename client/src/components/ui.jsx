import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';

const cx = (...c) => c.filter(Boolean).join(' ');
export { cx };

const VARIANTS = {
  primary: 'bg-maroon-600 text-white hover:bg-maroon-700 shadow-sm shadow-maroon-900/20',
  gold: 'bg-gold-400 text-maroon-900 hover:bg-gold-300 shadow-sm',
  outline: 'border border-maroon-600/30 text-maroon-700 hover:bg-maroon-50 bg-white',
  ghost: 'text-maroon-700 hover:bg-maroon-50',
  danger: 'bg-red-600 text-white hover:bg-red-700',
  'danger-outline': 'border border-red-300 text-red-700 hover:bg-red-50 bg-white',
};
const SIZES = { sm: 'px-3 py-1.5 text-sm', md: 'px-4.5 py-2.5 text-[15px]', lg: 'px-6 py-3 text-base' };

export function Button({ variant = 'primary', size = 'md', loading = false, className, children, disabled, type = 'button', ...props }) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-60',
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...props}
    >
      {loading && <Spinner className="size-4" />}
      {children}
    </button>
  );
}

export function Spinner({ className = 'size-6' }) {
  return (
    <svg className={cx('animate-spin', className)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity=".2" strokeWidth="3" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** Branded loader for whole pages: pulsing logo + sliding gold bar (same look as the startup splash). */
export function PageLoader({ label = 'Loading…' }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4" role="status" aria-live="polite">
      <img src="/logo-mark.png" alt="" aria-hidden="true" className="size-16 animate-[kn-pulse_1.6s_ease-in-out_infinite] object-contain motion-reduce:animate-none" />
      <span className="relative block h-[3px] w-32 overflow-hidden rounded-full bg-gold-100">
        <span className="absolute inset-y-0 left-0 w-2/5 animate-[kn-slide_1.1s_ease-in-out_infinite] rounded-full bg-gold-400 motion-reduce:animate-none" />
      </span>
      <span className="text-sm text-maroon-900/60">{label}</span>
    </div>
  );
}

/** Grey placeholder block that shimmers while content loads. */
export function Skeleton({ className }) {
  return <span aria-hidden="true" className={cx('block animate-pulse rounded-lg bg-maroon-900/[.07]', className)} />;
}

/** Label + control + hint/error wiring with proper aria attributes. */
export function Field({ label, error, hint, required, children, className }) {
  const id = useId();
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className={cx('space-y-1.5', className)}>
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-maroon-900/80">
          {label} {required && <span className="text-maroon-500" aria-hidden="true">*</span>}
        </label>
      )}
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy, required })}
      {error ? (
        <p id={`${id}-err`} className="text-[13px] text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[13px] text-maroon-900/50">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function TextInput({ label, error, hint, required, className, ...props }) {
  return (
    <Field label={label} error={error} hint={hint} required={required} className={className}>
      {(a) => <input className="input" {...a} {...props} />}
    </Field>
  );
}

export function PasswordInput({ label = 'Password', error, hint, ...props }) {
  const [show, setShow] = useState(false);
  return (
    <Field label={label} error={error} hint={hint} required={props.required}>
      {(a) => (
        <div className="relative">
          <input className="input pr-16" type={show ? 'text' : 'password'} {...a} {...props} />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute inset-y-0 right-2 my-auto h-8 rounded-lg px-2 text-xs font-medium text-maroon-700 hover:bg-maroon-50"
            aria-label={show ? 'Hide password' : 'Show password'}
          >
            {show ? 'Hide' : 'Show'}
          </button>
        </div>
      )}
    </Field>
  );
}

export function SelectInput({ label, error, hint, required, options = [], placeholder = 'Select…', className, ...props }) {
  return (
    <Field label={label} error={error} hint={hint} required={required} className={className}>
      {(a) => (
        <select className="input appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 12 12%22><path d=%22M2 4l4 4 4-4%22 fill=%22none%22 stroke=%22%237B1E2E%22 stroke-width=%221.5%22/></svg>')] bg-[right_0.9rem_center] bg-no-repeat pr-9" {...a} {...props}>
          <option value="">{placeholder}</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

export function TextArea({ label, error, hint, required, className, ...props }) {
  return (
    <Field label={label} error={error} hint={hint} required={required} className={className}>
      {(a) => <textarea className="input min-h-28 resize-y" {...a} {...props} />}
    </Field>
  );
}

/** Multi-select as toggle chips (aria-pressed). Empty selection = "no preference". */
export function ChipSelect({ label, options, value = [], onChange, hint, hideLabel = false }) {
  const toggle = (v) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  return (
    <fieldset className="space-y-2">
      <legend className={hideLabel ? 'sr-only' : 'text-sm font-medium text-maroon-900/80'}>{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(o.value)}
              className={cx(
                'rounded-full border px-3 py-1.5 text-sm transition',
                on ? 'border-maroon-600 bg-maroon-600 text-white' : 'border-maroon-900/15 bg-white text-maroon-900/75 hover:border-gold-400'
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>
      {hint !== '' && <p className="text-[13px] text-maroon-900/50">{hint ?? (value.length ? `${value.length} selected` : 'None selected — open to all')}</p>}
    </fieldset>
  );
}

/** Free-text tags (communities, cities). Enter or comma adds. */
export function TagInput({ label, value = [], onChange, placeholder, hint, max = 20, hideLabel = false }) {
  const [draft, setDraft] = useState('');
  const id = useId();
  const add = () => {
    const v = draft.trim();
    if (v && !value.some((x) => x.toLowerCase() === v.toLowerCase()) && value.length < max) onChange([...value, v]);
    setDraft('');
  };
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'block text-sm font-medium text-maroon-900/80'}>
        {label}
      </label>
      <div className="input flex flex-wrap items-center gap-1.5 py-2">
        {value.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded-full bg-gold-100 px-2.5 py-0.5 text-sm text-maroon-800">
            {t}
            <button type="button" onClick={() => onChange(value.filter((x) => x !== t))} aria-label={`Remove ${t}`} className="text-maroon-600 hover:text-maroon-900">
              ×
            </button>
          </span>
        ))}
        <input
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              add();
            } else if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1));
          }}
          onBlur={add}
          placeholder={value.length ? '' : placeholder}
          className="min-w-24 flex-1 bg-transparent py-0.5 text-[15px] outline-none"
        />
      </div>
      {hint !== '' && <p className="text-[13px] text-maroon-900/50">{hint ?? 'Press Enter to add. Leave empty for no preference.'}</p>}
    </div>
  );
}

const TONES = {
  error: 'bg-red-50 text-red-800 ring-red-200',
  success: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  info: 'bg-gold-50 text-maroon-900 ring-gold-200',
  warning: 'bg-amber-50 text-amber-900 ring-amber-200',
};
export function Alert({ tone = 'error', title, children, className }) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cx('rounded-xl px-4 py-3 text-sm ring-1', TONES[tone], className)}>
      {title && <p className="font-semibold">{title}</p>}
      {children}
    </div>
  );
}

export function EmptyState({ title, body, action, icon }) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 grid size-14 place-items-center rounded-full bg-gold-50 text-gold-500">{icon || <img src="/logo-mark.png" alt="" className="size-10 object-contain" />}</div>
      <h3 className="text-2xl font-semibold text-maroon-800">{title}</h3>
      {body && <p className="mt-2 max-w-md text-sm text-maroon-900/60">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <p className="text-lg font-semibold text-maroon-800">We couldn't load this</p>
      <p className="mt-1 text-sm text-maroon-900/60">{message}</p>
      {onRetry && (
        <Button variant="outline" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function Toggle({ checked, onChange, label, description, disabled }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <label htmlFor={id} className="font-medium text-maroon-900">
          {label}
        </label>
        {description && <p className="text-sm text-maroon-900/55">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx('relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50', checked ? 'bg-maroon-600' : 'bg-maroon-900/20')}
      >
        <span className={cx('absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition', checked && 'translate-x-5')} />
      </button>
    </div>
  );
}

/** Rendered into <body> so a transformed/animated parent can't trap it; always centred in the viewport. */
export function Modal({ open, title, children, onClose }) {
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // stop the page behind from scrolling
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-maroon-900/40 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="card max-h-[calc(100dvh-2rem)] w-full max-w-md animate-fade-up overflow-y-auto overscroll-contain p-6" onMouseDown={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start justify-between gap-3">
          <h2 className="text-2xl font-semibold text-maroon-800">{title}</h2>
          {onClose && (
            <button type="button" onClick={onClose} aria-label="Close" className="-mt-1 -mr-2 rounded-full p-2 text-maroon-900/50 hover:bg-maroon-50 hover:text-maroon-800">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" /></svg>
            </button>
          )}
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

export function ProgressBar({ value }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-maroon-900/10" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-gradient-to-r from-maroon-600 to-gold-400 transition-all duration-700" style={{ width: `${value}%` }} />
    </div>
  );
}
