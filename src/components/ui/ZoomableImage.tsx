import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, X } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * صورة قابلة للتكبير — تُستخدم لصور أسئلة الامتحان.
 * تُعرض في الحجم الطبيعي داخل الصفحة، وبالضغط عليها تُفتح بملء الشاشة (اختياري: بدون قفل تمرير الصفحة).
 */
export function ZoomableImage({
  src,
  alt,
  className,
  imgClassName,
  disabled = false,
}: {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!src) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => !disabled && setOpen(true)}
        disabled={disabled}
        className={cn('group relative block w-full overflow-hidden rounded-2xl border border-line bg-surface-2 text-start', !disabled && 'cursor-zoom-in', className)}
        aria-label={`تكبير ${alt}`}
      >
        <img src={src} alt={alt} className={cn('h-auto w-full object-contain', imgClassName)} loading="lazy" decoding="async" />
        {!disabled && (
          <span className="pointer-events-none absolute bottom-2 end-2 inline-flex items-center gap-1 rounded-lg bg-navy-950/70 px-2 py-1 text-[11px] font-bold text-white opacity-90 backdrop-blur transition-opacity group-hover:opacity-100">
            <Maximize2 className="h-3 w-3" aria-hidden />
            اضغط للتكبير
          </span>
        )}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/90 p-3 sm:p-8"
            role="dialog"
            aria-modal="true"
            aria-label={alt}
            onClick={() => setOpen(false)}
          >
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="absolute end-3 top-3 z-10 grid h-10 w-10 place-items-center rounded-xl bg-white/10 text-white hover:bg-white/20"
              aria-label="إغلاق الصورة"
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
            <img
              src={src}
              alt={alt}
              className="max-h-full max-w-full rounded-xl object-contain"
              onClick={(event) => event.stopPropagation()}
            />
          </div>,
          document.body,
        )}
    </>
  );
}
