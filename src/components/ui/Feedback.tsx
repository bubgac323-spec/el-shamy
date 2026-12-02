import type { ReactNode } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Inbox, Info, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './Button';
import { Skeleton, Spinner } from './Primitives';

export type AlertVariant = 'info' | 'success' | 'warning' | 'error';

const ALERT_STYLES: Record<AlertVariant, { icon: typeof Info; className: string }> = {
  info: { icon: Info, className: 'border-navy-200 bg-navy-50/80 text-navy-800 dark:border-navy-500/40 dark:bg-navy-500/10 dark:text-navy-100' },
  success: { icon: CheckCircle2, className: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100' },
  warning: { icon: AlertTriangle, className: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100' },
  error: { icon: AlertCircle, className: 'border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-100' },
};

export function Alert({
  variant = 'info',
  title,
  children,
  className,
  action,
}: {
  variant?: AlertVariant;
  title?: string;
  children?: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  const style = ALERT_STYLES[variant];
  const Icon = style.icon;
  return (
    <div className={cn('flex items-start gap-3 rounded-2xl border p-4', style.className, className)} role={variant === 'error' ? 'alert' : 'status'}>
      <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 text-sm leading-relaxed">
        {title && <p className="font-bold">{title}</p>}
        {children && <div className={cn(title && 'mt-1')}>{children}</div>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-surface/60 px-6 py-12 text-center', className)}>
      <span className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-surface-2 text-muted">
        {icon ?? <Inbox className="h-7 w-7" aria-hidden />}
      </span>
      <h3 className="text-base font-bold sm:text-lg">{title}</h3>
      {description && <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'تعذّر تحميل البيانات',
  message,
  onRetry,
  className,
}: {
  title?: string;
  message?: string | null;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50/50 px-6 py-10 text-center dark:border-red-500/30 dark:bg-red-500/5', className)} role="alert">
      <span className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-red-100 text-red-600 dark:bg-red-500/20 dark:text-red-300">
        <AlertCircle className="h-6 w-6" aria-hidden />
      </span>
      <h3 className="text-base font-bold sm:text-lg">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">{message ?? 'حدث خطأ غير متوقع. حاول مرة أخرى.'}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry} icon={<RefreshCw className="h-4 w-4" aria-hidden />}>
          إعادة المحاولة
        </Button>
      )}
    </div>
  );
}

export function PageLoader({ label = 'جاري التحميل...' }: { label?: string }) {
  return (
    <div className="flex min-h-[45vh] flex-col items-center justify-center gap-3" role="status" aria-live="polite">
      <Spinner className="h-9 w-9" />
      <p className="text-sm font-medium text-muted">{label}</p>
    </div>
  );
}

export function LoadingBlock({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('space-y-3', className)} aria-hidden>
      {Array.from({ length: rows }).map((_, index) => (
        <Skeleton key={index} className={cn('h-16 w-full', index % 2 === 1 && 'opacity-80')} />
      ))}
    </div>
  );
}
