import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { COURSE_IMAGE_FALLBACK, MAX_DOCUMENT_BYTES } from './constants';
import type { Timestamp } from '@/lib/db/types';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function generateId(length = 20): string {
  const cryptoObj = typeof crypto !== 'undefined' ? crypto : undefined;
  if (cryptoObj?.randomUUID) return cryptoObj.randomUUID().replace(/-/g, '').slice(0, length);
  let out = '';
  while (out.length < length) out += Math.random().toString(36).slice(2);
  return out.slice(0, length);
}

export function toMillis(value: Timestamp | Date | number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return value;
  if (value instanceof Date) return value.getTime();
  return value.toMillis();
}

export function toDate(value: Timestamp | Date | number | null | undefined): Date | null {
  const ms = toMillis(value);
  return ms === null ? null : new Date(ms);
}

const currencyFormatter = new Intl.NumberFormat('ar-EG', {
  style: 'currency',
  currency: 'EGP',
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat('ar-EG');

export function formatCurrency(amount: number): string {
  return currencyFormatter.format(amount);
}

/** كورس مجاني: السعر صفر أو أقل — يظهر «مجاني» بدل السعر وتُخفى نصوص الدفع */
export function isFreeCourse(price: number | null | undefined): boolean {
  return (price ?? 0) <= 0;
}

export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

export function formatDate(value: Timestamp | Date | number | null | undefined): string {
  const date = toDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' }).format(date);
}

export function formatDateTime(value: Timestamp | Date | number | null | undefined): string {
  const date = toDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat('ar-EG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatRelativeTime(value: Timestamp | Date | number | null | undefined): string {
  const ms = toMillis(value);
  if (ms === null) return '—';
  const diff = ms - Date.now();
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat('ar', { numeric: 'auto' });
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (abs < minute) return 'الآن';
  if (abs < hour) return rtf.format(Math.round(diff / minute), 'minute');
  if (abs < day) return rtf.format(Math.round(diff / hour), 'hour');
  if (abs < 30 * day) return rtf.format(Math.round(diff / day), 'day');
  if (abs < 365 * day) return rtf.format(Math.round(diff / (30 * day)), 'month');
  return rtf.format(Math.round(diff / (365 * day)), 'year');
}

export function formatDuration(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/**
 * صيغة العدد العربي الصحيحة: «قسم واحد»، «قسمان»، «3 أقسام»، «11 قسماً».
 * تُستخدم لكل الأسماء الظاهرة للطالب بدل «1 أقسام» و«2 محاضرة».
 */
export function formatCount(count: number, forms: { one: string; two: string; few: string; many: string }): string {
  const value = Number.isFinite(count) ? Math.max(0, Math.round(count)) : 0;
  if (value === 0) return `${formatNumber(0)} ${forms.many}`;
  if (value === 1) return forms.one;
  if (value === 2) return forms.two;
  if (value >= 3 && value <= 10) return `${formatNumber(value)} ${forms.few}`;
  return `${formatNumber(value)} ${forms.many}`;
}

export const AR = {
  section: { one: 'قسم واحد', two: 'قسمان', few: 'أقسام', many: 'قسماً' },
  lecture: { one: 'محاضرة واحدة', two: 'محاضرتان', few: 'محاضرات', many: 'محاضرة' },
  question: { one: 'سؤال واحد', two: 'سؤالان', few: 'أسئلة', many: 'سؤالاً' },
  minute: { one: 'دقيقة واحدة', two: 'دقيقتان', few: 'دقائق', many: 'دقيقة' },
  hour: { one: 'ساعة واحدة', two: 'ساعتان', few: 'ساعات', many: 'ساعة' },
} as const;

/** عدد المحاضرات — «محاضرة واحدة / محاضرتان / 5 محاضرات» */
export function formatLectures(count: number): string {
  return formatCount(count, AR.lecture);
}

/** عدد الأقسام — «قسم واحد / قسمان / 4 أقسام» */
export function formatSections(count: number): string {
  return formatCount(count, AR.section);
}

/**
 * مدة بالفيديو: «—» لو غير معروفة (لا نعرض «0 دقيقة» أبداً)،
 * وإلا «35 دقيقة» أو «ساعة و 20 دقيقة».
 */
export function formatVideoDuration(minutes: number | null | undefined): string | null {
  if (minutes === null || minutes === undefined) return null;
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  if (minutes < 60) return `${formatNumber(Math.round(minutes))} ${minutes === 1 ? 'دقيقة' : minutes === 2 ? 'دقيقتين' : 'دقيقة'}`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  const hoursLabel = h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : `${formatNumber(h)} ساعات`;
  return m > 0 ? `${hoursLabel} و ${formatNumber(m)} دقيقة` : hoursLabel;
}

export function formatMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '—';
  if (minutes < 60) return `${formatNumber(Math.round(minutes))} دقيقة`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m > 0 ? `${formatNumber(h)} س و ${formatNumber(m)} د` : `${formatNumber(h)} ساعة`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${formatNumber(bytes)} بايت`;
  if (bytes < 1024 * 1024) return `${formatNumber(Number((bytes / 1024).toFixed(1)))} ك.ب`;
  return `${formatNumber(Number((bytes / (1024 * 1024)).toFixed(1)))} م.ب`;
}

export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 11) return `${digits.slice(0, 3)} ${digits.slice(3, 7)} ${digits.slice(7)}`;
  return phone;
}

export function daysRemaining(value: Timestamp | Date | number | null | undefined): number {
  const ms = toMillis(value);
  if (ms === null) return 0;
  return Math.max(0, Math.ceil((ms - Date.now()) / 86_400_000));
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ط';
  if (parts.length === 1) return parts[0].slice(0, 1);
  return `${parts[0].slice(0, 1)}${parts[parts.length - 1].slice(0, 1)}`;
}

/** تطبيع النص العربي للبحث: إزالة التشكيل وتوحيد الألف والياء والتاء المربوطة */
export function normalizeArabic(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ');
}

/** توحيد رقم الموبايل المصري إلى الصيغة 01XXXXXXXXX */
export function normalizePhone(input: string): string {
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  let digits = input.replace(/[٠-٩]/g, (d) => String(arabicDigits.indexOf(d))).replace(/\D/g, '');
  if (digits.startsWith('0020')) digits = `0${digits.slice(4)}`;
  else if (digits.startsWith('201') && digits.length === 12) digits = `0${digits.slice(2)}`;
  else if (digits.startsWith('+20')) digits = `0${digits.slice(3)}`;
  return digits;
}

export function isValidEgyptianPhone(phone: string): boolean {
  return /^01[0125]\d{8}$/.test(normalizePhone(phone));
}

/** رقم واتساب بصيغة international (201XXXXXXXXX) — يقبل 010… أو 2010… أو +2010… */
export function normalizeWhatsapp(input: string): string {
  const local = normalizePhone(input);
  if (/^01[0125]\d{8}$/.test(local)) return `2${local}`;
  return input.replace(/\D/g, '');
}

/** رابط صورة الكورس — يعود للصورة الافتراضية إذا لم يحدد الأدمن رابطاً */
export function courseImageUrl(url: string | null | undefined): string {
  return url?.trim() || COURSE_IMAGE_FALLBACK;
}

/**
 * صورة مرفوعة من الجهاز ومخزّنة كـ base64 داخل Firestore (بدون Firebase Storage):
 * data:image/jpeg;base64,… أو png أو webp.
 */
export function isImageDataUrl(value: string): boolean {
  const match = /^data:image\/(jpeg|png|webp);base64,/.exec(value);
  if (!match) return false;
  const payload = value.slice(match[0].length);
  return payload.length > 0 && /^[A-Za-z0-9+/]/.test(payload);
}

/**
 * إيصال دفع كصورة base64 فقط — jpeg أو png أو webp.
 * ممنوع https أو أي رابط آخر: الإيصالات تُعرض كصورة، والرابط الخارجي كان يفتح باب صفحات مزوّرة.
 */
export function isReceiptDataUrl(value: string): boolean {
  return isImageDataUrl(value.trim());
}

/** الحجم التقريبي للمستند بالبايت كما يحسبه Firestore (UTF-8) */
export function estimateDocumentBytes(data: unknown): number {
  try {
    const json = JSON.stringify(data);
    if (!json) return 0;
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(json).length;
    return json.length;
  } catch {
    return 0;
  }
}

/**
 * حدّ Firestore للمستند الواحد هو 1 ميجابايت — نتحقق قبل الكتابة حتى لا تفشل العملية برسالة إنجليزية غامضة.
 * يرمي خطأً عربياً واضحاً إذا تجاوز الحجم الحد الآمن.
 */
export function assertDocumentSize(data: unknown, label = 'البيانات'): void {
  const bytes = estimateDocumentBytes(data);
  if (bytes > MAX_DOCUMENT_BYTES) {
    throw new Error(`حجم ${label} كبير جداً (${formatFileSize(bytes)}) — الحد الأقصى 1 ميجابايت. اختر صورة أصغر أو قلّل النصوص الطويلة.`);
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
