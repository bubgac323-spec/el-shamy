import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { PLATFORM_NAME } from '@/lib/constants';

/** علامة الشعار: حرف "ش" هندسي مرسوم كـ SVG (بدون صور جاهزة) */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'grid place-items-center rounded-xl bg-gradient-to-br from-gold-300 via-gold-500 to-gold-600 shadow-gold',
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 64 64" className="h-[68%] w-[68%] text-navy-950" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M50 28V38H14V44A8 8 0 0 0 22 52H26A8 8 0 0 0 34 44V41" />
        <path d="M41 38V29" />
        <path d="M32 38V29" />
        <circle cx="41" cy="15" r="2.8" fill="currentColor" stroke="none" />
        <circle cx="34.5" cy="21" r="2.8" fill="currentColor" stroke="none" />
        <circle cx="47.5" cy="21" r="2.8" fill="currentColor" stroke="none" />
      </svg>
    </span>
  );
}

export function Logo({
  size = 'md',
  inverted = false,
  className,
}: {
  size?: 'sm' | 'md' | 'lg';
  inverted?: boolean;
  className?: string;
}) {
  const markSize = size === 'lg' ? 'h-12 w-12' : size === 'sm' ? 'h-9 w-9' : 'h-10 w-10';
  const titleSize = size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-lg' : 'text-xl';
  return (
    <Link to="/" className={cn('group inline-flex items-center gap-2.5', className)} aria-label={`${PLATFORM_NAME} — الصفحة الرئيسية`}>
      <BrandMark className={cn(markSize, 'transition-transform duration-300 group-hover:scale-105')} />
      <span className="flex flex-col leading-none">
        <span className={cn('font-extrabold tracking-tight', titleSize, inverted ? 'text-white' : 'text-fg')}>
          {PLATFORM_NAME}
        </span>
        <span className={cn('mt-1 text-[11px] font-semibold', inverted ? 'text-gold-300' : 'text-gold-700 dark:text-gold-300')}>
          منصة تعليمية
        </span>
      </span>
    </Link>
  );
}
