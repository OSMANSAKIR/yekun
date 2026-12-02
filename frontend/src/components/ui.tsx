import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';
import { describeError } from '../lib/labels';

const cx = (...classes: (string | false | undefined)[]) => classes.filter(Boolean).join(' ');

type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger' | 'inverse';
const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-brand-700 text-white hover:bg-brand-600 shadow-sm',
  // The orange accent is kept for the one main action of a screen.
  accent: 'bg-signal-500 text-brand-950 font-semibold hover:bg-signal-400 shadow-sm',
  secondary: 'bg-white text-stone-700 ring-1 ring-stone-300 hover:bg-cream-50',
  ghost: 'text-stone-600 hover:bg-stone-100',
  danger: 'bg-white text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50',
  // For dark (forest) surfaces such as the sidebar.
  inverse: 'text-cream-50 ring-1 ring-cream-200/40 hover:bg-white/10 hover:ring-cream-200/70',
};

export function Button({
  variant = 'primary',
  loading = false,
  className,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; loading?: boolean }) {
  return (
    <button
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium whitespace-nowrap transition',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-600',
        'disabled:cursor-not-allowed disabled:opacity-50',
        BUTTON_VARIANTS[variant],
        className,
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <Spinner className="size-4" />}
      {children}
    </button>
  );
}

export function Card({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('rounded-2xl bg-white shadow-sm ring-1 ring-cream-200', className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-4 border-b border-cream-100 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-brand-900">{title}</h2>
          {actions}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-stone-600">{label}</span>
      {children}
      {hint && <span className="block text-xs text-stone-400">{hint}</span>}
    </label>
  );
}

const CONTROL =
  'block w-full rounded-lg border-0 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm ring-1 ring-stone-300 placeholder:text-stone-400 focus:ring-2 focus:ring-signal-600 focus:outline-none';

export const Input = ({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) => (
  <input className={cx(CONTROL, className)} {...props} />
);

export const Select = ({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select className={cx(CONTROL, 'pr-8', className)} {...props}>
    {children}
  </select>
);

type Tone = 'green' | 'red' | 'amber' | 'slate' | 'steel';
const TONES: Record<Tone, string> = {
  green: 'bg-brand-50 text-brand-700 ring-brand-600/20',
  red: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  amber: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  slate: 'bg-stone-100 text-stone-700 ring-stone-500/20',
  steel: 'bg-steel-100 text-steel-700 ring-steel-500/20',
};

export const Badge = ({ tone, children }: { tone: Tone; children: ReactNode }) => (
  <span className={cx('inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset', TONES[tone])}>
    {children}
  </span>
);

export const Spinner = ({ className = 'size-5' }: { className?: string }) => (
  <svg className={cx('animate-spin text-current', className)} viewBox="0 0 24 24" fill="none" aria-hidden>
    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
    <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
  </svg>
);

export const Loading = () => (
  <div className="flex justify-center py-10 text-brand-700">
    <Spinner />
  </div>
);

export function ErrorAlert({ error }: { error: unknown }) {
  const { title, details, code } = describeError(error);
  return (
    <div role="alert" className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-rose-200">
      <p className="font-medium">{title}</p>
      {details.length > 0 && (
        <ul className="mt-1 list-disc pl-5 text-rose-700">
          {details.map((detail) => (
            <li key={detail}>{detail}</li>
          ))}
        </ul>
      )}
      {code && <p className="mt-1 font-mono text-xs text-rose-500">{code}</p>}
    </div>
  );
}

export const EmptyState = ({ children }: { children: ReactNode }) => (
  <p className="py-8 text-center text-sm text-stone-500">{children}</p>
);

export function Pagination({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (page: number) => void }) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-end gap-2 pt-4 text-sm text-stone-600">
      <Button variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Önceki
      </Button>
      <span className="tabular px-2">
        {page} / {totalPages}
      </span>
      <Button variant="secondary" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
        Sonraki
      </Button>
    </div>
  );
}

/** A small tab-like switch between a few options (period, currency, operation). */
export function Segmented<T extends string>({ options, value, onChange, label }: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg bg-cream-100 p-1 text-sm">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={cx(
            'rounded-md px-3 py-1 font-medium transition focus-visible:outline-2 focus-visible:outline-signal-600',
            value === option.value ? 'bg-brand-700 text-cream-50 shadow-sm' : 'text-stone-600 hover:text-brand-800',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
