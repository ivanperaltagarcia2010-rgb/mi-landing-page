import { forwardRef, useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { IconX } from './icons';

export function cx(...c: Array<string | false | null | undefined>) {
  return c.filter(Boolean).join(' ');
}

// ── Button ───────────────────────────────────────────────────────

type Variant = 'primary' | 'secondary' | 'ghost' | 'accent' | 'danger';
type Size = 'sm' | 'md' | 'lg';

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean; icon?: ReactNode }>(
  function Button({ variant = 'primary', size = 'md', loading, icon, className, children, disabled, ...rest }, ref) {
    const v: Record<Variant, string> = {
      primary: 'bg-ink text-canvas hover:bg-ink/90 shadow-soft',
      accent: 'bg-accent text-white hover:brightness-[1.05] shadow-soft',
      secondary: 'bg-surface text-ink border border-line hover:bg-sunken',
      ghost: 'text-muted hover:text-ink hover:bg-sunken',
      danger: 'bg-danger/10 text-danger hover:bg-danger/15',
    };
    const s: Record<Size, string> = {
      sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-lg',
      md: 'h-10 px-4 text-sm gap-2 rounded-xl',
      lg: 'h-12 px-6 text-[15px] gap-2 rounded-xl',
    };
    return (
      <button
        ref={ref}
        className={cx('inline-flex items-center justify-center font-medium transition-all duration-200 active:scale-[0.98] disabled:opacity-45 disabled:pointer-events-none select-none', v[variant], s[size], className)}
        disabled={disabled || loading}
        {...rest}
      >
        {loading ? <Spinner size={16} /> : icon}
        {children}
      </button>
    );
  },
);

export function IconButton({ label, children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button aria-label={label} title={label} className={cx('inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted transition-colors hover:bg-sunken hover:text-ink', className)} {...rest}>
      {children}
    </button>
  );
}

export function Spinner({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={cx('animate-spin', className)} aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity=".2" strokeWidth="2" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

// ── Layout primitives ────────────────────────────────────────────

export function Card({ className, children, as: As = 'section', ...rest }: { className?: string; children: ReactNode; as?: any } & Record<string, any>) {
  return <As className={cx('card', className)} {...rest}>{children}</As>;
}

export function PageHeader({ eyebrow, title, subtitle, actions }: { eyebrow?: string; title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between animate-fade-up">
      <div>
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="display text-[34px] leading-[1.05] sm:text-[42px]">{title}</h1>
        {subtitle && <p className="mt-2 max-w-xl text-[15px] text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-muted">{children}</h2>
      {action}
    </div>
  );
}

export function Stat({ label, value, unit, hint, className }: { label: string; value: ReactNode; unit?: string; hint?: ReactNode; className?: string }) {
  return (
    <div className={cx('min-w-0', className)}>
      <p className="eyebrow truncate">{label}</p>
      <p className="mt-1.5 flex items-baseline gap-1">
        <span className="tnum text-[26px] font-light tracking-tight sm:text-[30px]">{value}</span>
        {unit && <span className="text-[13px] text-muted">{unit}</span>}
      </p>
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </div>
  );
}

export function Delta({ pct, invert }: { pct: number | null; invert?: boolean }) {
  if (pct == null || !Number.isFinite(pct)) return <span className="text-faint">sin referencia</span>;
  const up = pct >= 0;
  const good = invert ? !up : up;
  return (
    <span className={cx('tnum', Math.abs(pct) < 1 ? 'text-muted' : good ? 'text-sage' : 'text-accent-ink')}>
      {up ? '↑' : '↓'} {Math.abs(pct).toFixed(0)} %
    </span>
  );
}

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'sage' | 'warn' | 'danger'; className?: string }) {
  const t = {
    neutral: 'bg-sunken text-muted',
    accent: 'bg-accent-soft text-accent-ink',
    sage: 'bg-sage/15 text-sage',
    warn: 'bg-warn/12 text-warn',
    danger: 'bg-danger/10 text-danger',
  }[tone];
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium', t, className)}>{children}</span>;
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center animate-fade-in">
      {icon && <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-sunken text-muted">{icon}</div>}
      <p className="display text-2xl">{title}</p>
      {text && <p className="mt-2 max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cx('h-1.5 w-full overflow-hidden rounded-full bg-sunken', className)} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-accent transition-[width] duration-700 ease-out" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

// ── Form fields ──────────────────────────────────────────────────

export function Field({ label, hint, error, children, htmlFor, optional }: { label: string; hint?: ReactNode; error?: string; children: ReactNode; htmlFor?: string; optional?: boolean }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="flex items-baseline justify-between text-[13px] font-medium text-ink">
        <span>{label}</span>
        {optional && <span className="text-[11px] font-normal text-faint">opcional</span>}
      </label>
      {children}
      {error ? <p className="text-xs text-danger" role="alert">{error}</p> : hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean; suffix?: string }>(function Input({ className, invalid, suffix, ...rest }, ref) {
  if (suffix) {
    return (
      <div className="relative">
        <input ref={ref} className={cx('input pr-12', invalid && 'input-error', className)} aria-invalid={invalid || undefined} {...rest} />
        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-faint">{suffix}</span>
      </div>
    );
  }
  return <input ref={ref} className={cx('input', invalid && 'input-error', className)} aria-invalid={invalid || undefined} {...rest} />;
});

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx('input appearance-none bg-[length:12px] bg-[right_14px_center] bg-no-repeat pr-9', className)} style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5 6 6.5l5-5' fill='none' stroke='%23998d82' stroke-width='1.5'/%3E%3C/svg%3E\")" }} {...rest}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx('input min-h-[88px] resize-y', className)} {...rest} />;
}

export function Segmented<T extends string>({ value, onChange, options, className, size = 'md', ariaLabel }: { value: T; onChange: (v: T) => void; options: Array<{ value: T; label: ReactNode }>; className?: string; size?: 'sm' | 'md'; ariaLabel?: string }) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className={cx('inline-flex rounded-xl bg-sunken p-1', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'flex-1 whitespace-nowrap rounded-lg font-medium transition-all duration-200',
            size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-1.5 text-[13px]',
            value === o.value ? 'bg-surface text-ink shadow-soft' : 'text-muted hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** 1–5 (or 1–10) discrete scale */
export function ScaleInput({ value, onChange, min = 1, max = 5, low, high, name }: { value: number | undefined; onChange: (v: number) => void; min?: number; max?: number; low?: string; high?: string; name: string }) {
  const items = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  return (
    <div>
      <div role="radiogroup" aria-label={name} className="flex gap-1.5">
        {items.map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            onClick={() => onChange(n)}
            className={cx(
              'tnum h-10 flex-1 rounded-xl border text-sm transition-all duration-200',
              value === n ? 'border-ink bg-ink text-canvas' : 'border-line bg-surface text-muted hover:border-faint hover:text-ink',
            )}
          >
            {n}
          </button>
        ))}
      </div>
      {(low || high) && (
        <div className="mt-1 flex justify-between text-[11px] text-faint">
          <span>{low}</span>
          <span>{high}</span>
        </div>
      )}
    </div>
  );
}

export function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: ReactNode }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <label htmlFor={id} className="text-sm font-medium">{label}</label>
        {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx('relative mt-0.5 h-6 w-10 shrink-0 rounded-full transition-colors duration-200', checked ? 'bg-accent' : 'bg-line')}
      >
        <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200', checked ? 'translate-x-[18px]' : 'translate-x-0.5')} />
      </button>
    </div>
  );
}

// ── Modal / bottom sheet ─────────────────────────────────────────

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    setTimeout(() => panel.current?.querySelector<HTMLElement>('input,select,textarea,button:not([data-close])')?.focus(), 50);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-ink/25 backdrop-blur-[2px] animate-fade-in" onClick={onClose} />
      <div ref={panel} className={cx('relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl bg-surface shadow-lift animate-sheet-up sm:rounded-3xl sm:animate-fade-up', wide ? 'sm:max-w-2xl' : 'sm:max-w-lg')}>
        <div className="flex items-center justify-between border-b border-line/70 px-6 py-4">
          <h2 className="display text-2xl">{title}</h2>
          <IconButton label="Cerrar" onClick={onClose} data-close>
            <IconX />
          </IconButton>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line/70 px-6 py-4 pb-safe">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({ open, onCancel, onConfirm, title, text, confirmLabel = 'Eliminar', busy }: { open: boolean; onCancel: () => void; onConfirm: () => void; title: string; text: ReactNode; confirmLabel?: string; busy?: boolean }) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
          <Button variant="danger" onClick={onConfirm} loading={busy}>{confirmLabel}</Button>
        </>
      }
    >
      <p className="text-sm text-muted">{text}</p>
    </Modal>
  );
}
