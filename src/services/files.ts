import { MAX_RECEIPT_BYTES, MAX_RECEIPT_DATA_URL_CHARS } from '@/lib/constants';
import type { AttachmentType } from '@/types/models';

/**
 * الملفات في هذه المنصة عبارة عن روابط URL — لا يوجد Firebase Storage ولا Cloud Functions.
 *  - صور الكورسات وصورة المستر: رابط مباشر يكتبه الأدمن.
 *  - مرفقات المحاضرات: رابط ملف (PDF أو صورة) يفتحه الطالب في تبويب جديد.
 *  - إيصال التحويل: يُضغط داخل المتصفح ويُحفظ كـ data URL داخل طلب الدفع نفسه (خاص بالطالب والأدمن).
 */

/* ───────────────────────────── روابط الصور والملفات ───────────────────────────── */

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function driveFileId(url: string): string | null {
  const match = url.match(/drive\.google\.com\/file\/d\/([\w-]+)/) ?? url.match(/[?&]id=([\w-]+)/);
  return match ? match[1] : null;
}

/**
 * يحوّل ما يكتبه الأدمن إلى رابط صورة صالح للعرض.
 * يقبل رابطاً مباشراً (https) أو مساراً داخل الموقع (/images/...)، ويحوّل روابط مشاركة Google Drive.
 * يُرجع سلسلة فارغة إذا كان الرابط غير صالح.
 */
export function normalizeImageUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/images/')) return trimmed;
  if (!isHttpUrl(trimmed)) return '';
  const id = driveFileId(trimmed);
  return id ? `https://drive.google.com/thumbnail?id=${id}&sz=w1600` : trimmed;
}

/** رابط ملف (PDF أو صورة) لفتحه في تبويب جديد — يحوّل روابط مشاركة Google Drive إلى صفحة العرض */
export function normalizeFileUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (!isHttpUrl(trimmed)) return '';
  const id = driveFileId(trimmed);
  return id ? `https://drive.google.com/file/d/${id}/view` : trimmed;
}

export function detectAttachmentType(name: string, url: string): AttachmentType {
  return `${name} ${url}`.toLowerCase().includes('.pdf') ? 'pdf' : 'image';
}

/* ───────────────────────────── إيصال التحويل ───────────────────────────── */

export interface CompressOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
}

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('تعذّر قراءة الصورة. تأكد أن الملف صورة صحيحة.'));
    };
    image.src = url;
  });
}

/** ضغط الصورة وتحويلها إلى WebP داخل المتصفح */
export async function compressImage(file: Blob, options: CompressOptions = {}): Promise<Blob> {
  const { maxWidth = 1280, maxHeight = 1280, quality = 0.82 } = options;
  const image = await loadImage(file);
  const scale = Math.min(1, maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('المتصفح لا يدعم معالجة الصور.');
  context.drawImage(image, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
  if (!blob) throw new Error('تعذّر ضغط الصورة.');
  return blob;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('تعذّر قراءة الصورة.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * يحوّل صورة الإيصال إلى data URL مضغوط يُحفظ داخل طلب الدفع نفسه.
 * حدّ حجم المستند في Firestore هو 1 ميجابايت، لذلك نضغط الصورة ونتحقق من الطول النهائي.
 */
export async function prepareReceipt(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('يُرجى اختيار صورة للإيصال (JPG أو PNG).');
  if (file.size > MAX_RECEIPT_BYTES) throw new Error('حجم الصورة أكبر من 3 ميجابايت.');

  const attempts: CompressOptions[] = [
    { maxWidth: 1200, maxHeight: 1200, quality: 0.72 },
    { maxWidth: 900, maxHeight: 900, quality: 0.55 },
    { maxWidth: 700, maxHeight: 700, quality: 0.45 },
  ];

  let dataUrl = '';
  for (const options of attempts) {
    dataUrl = await blobToDataUrl(await compressImage(file, options));
    if (dataUrl.length <= MAX_RECEIPT_DATA_URL_CHARS) return dataUrl;
  }
  throw new Error('الصورة كبيرة جداً حتى بعد الضغط. اختر صورة أصغر أو أعد تصوير الإيصال.');
}
