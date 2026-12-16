import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn, formatNumber } from '@/lib/utils';
import { Button } from './Button';

export interface TabItem {
  value: string;
  label: string;
  count?: number;
  icon?: ReactNode;
}

export function Tabs({
  items,
  value,
  onChange,
  className,
  ariaLabel = 'التبويبات',
}: {
  items: TabItem[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div className={cn('flex gap-2 overflow-x-auto pb-1', className)} role="tablist" aria-label={ariaLabel}>
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              'inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-all duration-200',
              active
                ? 'border-primary bg-primary text-primary-fg shadow-sm'
                : 'border-line bg-surface text-muted hover:border-accent/50 hover:text-fg',
            )}
          >
            {item.icon}
            <span>{item.label}</span>
            {typeof item.count === 'number' && (
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[13px] tabular',
                  active ? 'bg-white/20 text-white' : 'bg-surface-2 text-muted',
                )}
              >
                {formatNumber(item.count)}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Pagination({
  pageNumber,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  loading = false,
  className,
}: {
  pageNumber: number;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  loading?: boolean;
  className?: string;
}) {
  if (!hasPrev && !hasNext) return null;
  return (
    <div className={cn('flex items-center justify-between gap-3 pt-4', className)}>
      <Button variant="outline" size="sm" onClick={onPrev} disabled={!hasPrev || loading} icon={<ChevronRight className="h-4 w-4" aria-hidden />}>
        السابق
      </Button>
      <span className="text-sm font-semibold text-muted">
        صفحة <span className="tabular text-fg">{pageNumber}</span>
      </span>
      <Button variant="outline" size="sm" onClick={onNext} disabled={!hasNext || loading}>
        التالي
        <ChevronLeft className="h-4 w-4" aria-hidden />
      </Button>
    </div>
  );
}
