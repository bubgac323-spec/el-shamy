import type { Page } from '@/types/models';

/**
 * أدوات الترتيب والفلترة في المتصفح.
 *
 * كل استعلامات Firestore في المنصة تستخدم شرط `where` واحداً فقط (أو بلا شروط) بدون `orderBy`،
 * حتى لا يحتاج الموقع إلى أي فهرس مركّب (Composite Index) يُنشأ يدوياً من الكونسول.
 * الترتيب والفلترة الإضافية تتم هنا بعد جلب المستندات.
 */

/** وقت بالمللي ثانية لأي قيمة (Timestamp / Date / رقم) — يعيد 0 إذا الحقل غير موجود */
export function timeOf(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (value instanceof Date) return value.getTime();
  const candidate = value as { toMillis?: unknown };
  if (typeof candidate.toMillis === 'function') {
    const millis = (candidate.toMillis as () => number)();
    return Number.isFinite(millis) ? millis : 0;
  }
  return 0;
}

/** الأحدث أولاً حسب حقل زمني */
export function byNewest<T>(field: keyof T): (a: T, b: T) => number {
  return (a, b) => timeOf(b[field]) - timeOf(a[field]);
}

/** الأقدم أولاً حسب حقل زمني */
export function byOldest<T>(field: keyof T): (a: T, b: T) => number {
  return (a, b) => timeOf(a[field]) - timeOf(b[field]);
}

/**
 * ترقيم صفحات داخل المتصفح لقائمة مرتبة مسبقاً.
 * المؤشر هو إزاحة (offset) داخل القائمة — يتوافق مع `useCursorPagination`.
 */
export function paginate<T>(items: T[], cursor: unknown[] | null, pageSize: number): Page<T> {
  const offset = typeof cursor?.[0] === 'number' && cursor[0] >= 0 ? cursor[0] : 0;
  const slice = items.slice(offset, offset + pageSize);
  const hasMore = offset + pageSize < items.length;
  return {
    items: slice,
    cursor: hasMore ? [offset + pageSize] : null,
    hasMore,
  };
}
