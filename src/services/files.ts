import { backend } from '@/lib/backend';
import { MAX_ATTACHMENT_BYTES } from '@/lib/constants';
import { generateId } from '@/lib/utils';
import type { Attachment } from '@/types/models';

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

/** ضغط الصورة وتحويلها إلى WebP داخل المتصفح قبل الرفع */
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

function assertImage(file: File): void {
  if (!file.type.startsWith('image/')) throw new Error('يُرجى اختيار ملف صورة.');
}

/** صورة عامة (غلاف كورس / صورة المستر) — يُرجع رابط التحميل */
export async function uploadPublicImage(
  file: File,
  folder: 'courses' | 'site',
  onProgress?: (percent: number) => void,
): Promise<string> {
  assertImage(file);
  const blob = await compressImage(file, folder === 'courses' ? { maxWidth: 1280, maxHeight: 720 } : { maxWidth: 900, maxHeight: 1125 });
  const path = `public/${folder}/${Date.now()}-${generateId(8)}.webp`;
  return backend.storage.upload(path, blob, 'image/webp', onProgress);
}

/** صورة إيصال التحويل — ملف خاص يُقرأ للمالك والأدمن فقط */
export async function uploadReceipt(uid: string, file: File, onProgress?: (percent: number) => void): Promise<string> {
  assertImage(file);
  const blob = await compressImage(file, { maxWidth: 1400, maxHeight: 1400, quality: 0.8 });
  const path = `receipts/${uid}/${Date.now()}-${generateId(8)}.webp`;
  await backend.storage.upload(path, blob, 'image/webp', onProgress);
  return path;
}

/** مرفق محاضرة (PDF أو صورة) — للمشتركين فقط */
export async function uploadAttachment(
  courseId: string,
  lectureId: string,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<Attachment> {
  const isPdf = file.type === 'application/pdf';
  if (!isPdf && !file.type.startsWith('image/')) {
    throw new Error('يُسمح بملفات PDF أو الصور فقط.');
  }
  if (file.size > MAX_ATTACHMENT_BYTES) {
    throw new Error('حجم الملف أكبر من 20 ميجابايت.');
  }
  const blob = isPdf ? file : await compressImage(file, { maxWidth: 2000, maxHeight: 2000, quality: 0.85 });
  const safeName = file.name.replace(/[^\w.\u0600-\u06FF-]+/g, '-').slice(-80);
  const path = `attachments/${courseId}/${lectureId}/${Date.now()}-${safeName}${isPdf ? '' : '.webp'}`;
  await backend.storage.upload(path, blob, isPdf ? 'application/pdf' : 'image/webp', onProgress);
  return { id: generateId(12), name: file.name, type: isPdf ? 'pdf' : 'image', path, size: blob.size };
}

export async function getFileUrl(path: string): Promise<string> {
  return backend.storage.getUrl(path);
}

export async function deleteFile(path: string): Promise<void> {
  await backend.storage.remove(path);
}
