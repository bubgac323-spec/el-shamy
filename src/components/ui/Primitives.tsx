import type { HTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { clamp, cn, formatNumber, initials } from '@/lib/utils';

export function Card({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('card', className)} {...rest}>
      {children}
    </div>
  );
}

export type BadgeVariant = 'gold' | 'navy' | 'success' | 'danger' | 'warning' | 'neutral' | 'info';

const BADGE_STYLES: Record<BadgeVariant, string> = {
  gold: 'bg-gold-100 text-gold-800 border-gold-300/70 dark:bg-gold-500/15 dark:text-gold-200 dark:border-gold-400/30',
  navy: 'bg-navy-100 text-navy-800 border-navy-200 dark:bg-navy-500/20 dark:text-navy-100 dark:border-navy-400/30',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-400/30',
  danger: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-200 dark:border-red-400/30',
  warning: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-400/30',
  neutral: 'bg-surface-2 text-muted border-line',
  info: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-200 dark:border-sky-400/30',
};

export function Badge({
  variant = 'neutral',
  className,
  children,
}: {
  variant?: BadgeVariant;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[13px] font-semibold',
        BADGE_STYLES[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('h-6 w-6 animate-spin text-accent', className)} role="status" aria-label="جاري التحميل" />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton rounded-xl', className)} aria-hidden />;
}

const PROGRESS_TONES = {
  gold: 'bg-gradient-to-l from-gold-400 to-gold-500',
  navy: 'bg-gradient-to-l from-navy-500 to-navy-700 dark:from-navy-400 dark:to-navy-500',
  success: 'bg-gradient-to-l from-emerald-400 to-emerald-600',
} as const;

export function ProgressBar({
  value,
  className,
  showLabel = false,
  tone = 'gold',
  label = 'التقدّم',
}: {
  value: number;
  className?: string;
  showLabel?: boolean;
  tone?: keyof typeof PROGRESS_TONES;
  label?: string;
}) {
  const safe = clamp(Math.round(value), 0, 100);
  return (
    <div className={cn('w-full', className)}>
      {showLabel && (
        <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-muted">
          <span>{label}</span>
          <span className="tabular text-fg">{formatNumber(safe)}%</span>
        </div>
      )}
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-surface-2"
        role="progressbar"
        aria-valuenow={safe}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div className={cn('h-full rounded-full transition-all duration-500', PROGRESS_TONES[tone])} style={{ width: `${safe}%` }} />
      </div>
    </div>
  );
}

const AVATAR_SIZES = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
  xl: 'h-20 w-20 text-2xl',
} as const;

export function Avatar({
  name,
  src,
  size = 'md',
  className,
}: {
  name: string;
  src?: string | null;
  size?: keyof typeof AVATAR_SIZES;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-navy-700 to-navy-900 font-bold text-gold-300 ring-2 ring-gold-400/40',
        AVATAR_SIZES[size],
        className,
      )}
    >
      {src ? <img src={src} alt={name} className="h-full w-full object-cover" loading="lazy" decoding="async" /> : initials(name)}
    </span>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  align = 'center',
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: 'center' | 'start';
  className?: string;
}) {
  return (
    <div className={cn(align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl text-start', className)}>
      {eyebrow && (
        <p className="mb-2 inline-flex items-center gap-2 rounded-full border border-gold-300/60 bg-gold-50 px-3 py-1 text-xs font-bold text-gold-800 dark:border-gold-400/30 dark:bg-gold-500/10 dark:text-gold-300">
          {eyebrow}
        </p>
      )}
      <h2 className="text-2xl font-extrabold sm:text-3xl lg:text-4xl">{title}</h2>
      {description && <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">{description}</p>}
    </div>
  );
}

export function StatCard({
  icon,
  label,
  value,
  hint,
  className,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={cn('card p-4 sm:p-5', className)}>
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gold-100 text-gold-700 dark:bg-gold-500/15 dark:text-gold-300">
          {icon}
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-muted sm:text-sm">{label}</p>
          <p className="mt-0.5 text-xl font-extrabold tabular text-fg sm:text-2xl">{value}</p>
          {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
        </div>
      </div>
    </div>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn('h-px w-full bg-line', className)} role="separator" />;
}
