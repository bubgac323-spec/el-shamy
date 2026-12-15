import type { ComponentType } from 'react';

/**
 * علامات السوشيال مرسومة inline بنفس الأسلوب (خط واحد، سماكة واحدة، نفس المقاس)
 * عشان صف التواصل يبان متناسق ومقروء بدل أيقونات عامة متشابهة.
 */
type MarkProps = { className?: string };

const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: false,
} as const;

export function FacebookMark({ className }: MarkProps) {
  return (
    <svg {...base} className={className}>
      <rect x="3.2" y="3.2" width="17.6" height="17.6" rx="5" />
      <path d="M14.6 20.4v-6.1h2l.3-2.4h-2.3V10c0-.7.2-1.2 1.2-1.2h1.2V6.7c-.2 0-1-.1-1.9-.1-1.9 0-3.1 1.1-3.1 3.2v1.9H10v2.4h2v6.3" />
    </svg>
  );
}

export function InstagramMark({ className }: MarkProps) {
  return (
    <svg {...base} className={className}>
      <rect x="3.2" y="3.2" width="17.6" height="17.6" rx="5" />
      <circle cx="12" cy="12" r="4.1" />
      <circle cx="17" cy="7" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function TikTokMark({ className }: MarkProps) {
  return (
    <svg {...base} className={className}>
      <path d="M14.2 3.4v10.2a3.4 3.4 0 1 1-2.9-3.4" />
      <path d="M14.2 3.4c.3 2.4 1.9 4 4.3 4.2" />
    </svg>
  );
}

export function WhatsAppMark({ className }: MarkProps) {
  return (
    <svg {...base} className={className}>
      <path d="M12 3.6a8.2 8.2 0 0 0-7 12.4L3.7 20.4l4.5-1.2A8.2 8.2 0 1 0 12 3.6Z" />
      <path d="M9.1 9.2c0 3 2.4 5.4 5.4 5.4.5 0 .9-.4.9-.9v-.8l-1.8-.6-.9.8a6.6 6.6 0 0 1-2.1-2.1l.8-.9-.6-1.8h-.8c-.5 0-.9.4-.9.9Z" />
    </svg>
  );
}

export function PhoneMark({ className }: MarkProps) {
  return (
    <svg {...base} className={className}>
      <path d="M6.6 3.9h2.1l1.4 3.5-1.8 1.2a11.3 11.3 0 0 0 5.1 5.1l1.2-1.8 3.5 1.4v2.1c0 1.3-1 2.4-2.3 2.4-6 .2-11-4.8-10.8-10.8 0-1.3 1-2.1 2.3-2.1Z" />
    </svg>
  );
}

export const BRAND_MARKS: Record<string, ComponentType<MarkProps>> = {
  facebook: FacebookMark,
  instagram: InstagramMark,
  tiktok: TikTokMark,
  whatsapp: WhatsAppMark,
  phone: PhoneMark,
};
