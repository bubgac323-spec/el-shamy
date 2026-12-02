import { useEffect, useState } from 'react';
import { WATERMARK_MAX_SECONDS, WATERMARK_MIN_SECONDS } from '@/lib/constants';

interface WatermarkProps {
  text: string;
}

function randomPosition(): { top: number; left: number } {
  return {
    top: Math.round(6 + Math.random() * 70),
    left: Math.round(4 + Math.random() * 62),
  };
}

function randomDelay(): number {
  return (WATERMARK_MIN_SECONDS + Math.random() * (WATERMARK_MAX_SECONDS - WATERMARK_MIN_SECONDS)) * 1000;
}

/**
 * علامة مائية متحركة باسم الطالب ورقم هاتفه:
 * شفافة (15%)، تقفز لموضع عشوائي كل 20–30 ثانية، ولا تعترض النقرات.
 */
export function Watermark({ text }: WatermarkProps) {
  const [position, setPosition] = useState(randomPosition);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        setPosition(randomPosition());
        schedule();
      }, randomDelay());
    };
    schedule();
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      className="pointer-events-none absolute z-20 select-none whitespace-nowrap text-xs font-bold tracking-wide text-white transition-all duration-700 sm:text-sm md:text-base"
      style={{
        top: `${position.top}%`,
        left: `${position.left}%`,
        opacity: 0.15,
        textShadow: '0 1px 2px rgba(0,0,0,0.6)',
        direction: 'rtl',
      }}
      aria-hidden
    >
      {text}
    </div>
  );
}
