import { cn } from '@/lib/utils';

export type ButtonVariant = 'primary' | 'gold' | 'outline' | 'ghost' | 'danger' | 'subtle';
export type ButtonSize = 'sm' | 'md' | 'lg';

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:pointer-events-none disabled:opacity-60 active:scale-[0.98]';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-primary-fg shadow-sm hover:bg-navy-700 dark:hover:bg-navy-500',
  gold: 'bg-accent text-accent-fg shadow-gold hover:bg-gold-400',
  outline: 'border border-line bg-surface text-fg hover:border-accent/60 hover:bg-surface-2',
  ghost: 'text-fg hover:bg-surface-2',
  danger: 'bg-red-600 text-white hover:bg-red-700',
  subtle: 'bg-surface-2 text-fg hover:bg-line/70',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 rounded-lg px-3.5 text-sm',
  md: 'h-11 px-5 text-sm sm:text-base',
  lg: 'h-12 px-7 text-base sm:text-lg',
};

export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string): string {
  return cn(BASE, VARIANTS[variant], SIZES[size], className);
}
