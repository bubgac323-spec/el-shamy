import {
  ALLOWED_IMAGE_TYPES,
  IMAGE_JPEG_QUALITY,
  MAX_IMAGE_DATA_URL_CHARS,
  MAX_IMAGE_FILE_BYTES,
  MAX_IMAGE_WIDTH,
  MAX_QUESTION_IMAGE_CHARS,
  MAX_RECEIPT_BYTES,
  MAX_RECEIPT_DATA_URL_CHARS,
} from '@/lib/constants';
import { isImageDataUrl } from '@/lib/utils';
import type { AttachmentType } from '@/types/models';

/**
 * لا يوجد Firebase Storage ولا Cloud Functions في هذه المنصة:
 *  - صور الكورسات وصورة المستر: يختارها الأدمن من جهازه، تُصغَّر داخل المتصفح (canvas) وتُحفظ كـ base64 في Firestore.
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
 * يحوّل قيمة حقل الصورة إلى مصدر صورة صالح للعرض.
 * يقبل صورة مرفوعة من الجهاز (data URL)، أو رابطاً مباشراً (https)، أو مساراً داخل الموقع (/images/...)،
 * ويحوّل روابط مشاركة Google Drive. يُرجع سلسلة فارغة إذا كانت القيمة غير صالحة.
 */
export function normalizeImageUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/images/')) return trimmed;
  if (isImageDataUrl(trimmed)) return trimmed;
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
  // بعض المتصفحات القديمة لا تدعم WEBP — نحوّلها JPEG حتى تبقى قاعدة الإيصال (jpeg/png/webp) محققة
  if (blob.type !== 'image/webp') return new Blob([blob], { type: 'image/jpeg' });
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

/* ───────────────────────────── صور الأدمن (من الجهاز) ───────────────────────────── */

/**
 * يحوّل صورة اختارها الأدمن من جهازه إلى data URL مضغوط يُحفظ داخل مستند Firestore نفسه:
 *  - يقبل JPG و PNG و WEBP فقط ويرفض أي نوع آخر
 *  - يصغّر الصورة بعرض أقصى 800 بكسل (بدون تكبير) ويحوّلها إلى JPEG بجودة 0.8
 *  - يتحقق أن طول الصورة بعد التصغير لا يتجاوز الحصة المتاحة داخل المستند (حد Firestore 1 ميجابايت)
 */
export async function prepareImage(file: File): Promise<string> {
  const type = file.type.toLowerCase();
  const extensionOk = /\.(jpe?g|png|webp)$/i.test(file.name);
  if (!ALLOWED_IMAGE_TYPES.includes(type) && !(type === '' && extensionOk)) {
    throw new Error('يُرجى اختيار صورة بصيغة JPG أو PNG أو WEBP فقط.');
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    throw new Error('حجم الصورة كبير جداً (الحد الأقصى 12 ميجابايت). اختر صورة أصغر.');
  }

  const image = await loadImage(file);
  if (!image.naturalWidth || !image.naturalHeight) {
    throw new Error('تعذّر قراءة الصورة. تأكد أن الملف صورة صحيحة.');
  }

  const scale = Math.min(1, MAX_IMAGE_WIDTH / image.naturalWidth);
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('المتصفح لا يدعم معالجة الصور.');
  // خلفية بيضاء حتى لا تتحول المناطق الشفافة (PNG/WEBP) إلى اللون الأسود بعد التحويل إلى JPEG
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);

  const dataUrl = canvas.toDataURL('image/jpeg', IMAGE_JPEG_QUALITY);
  if (!dataUrl.startsWith('data:image/jpeg;base64,')) {
    throw new Error('تعذّر تجهيز الصورة. جرّب صورة أخرى.');
  }
  if (dataUrl.length > MAX_IMAGE_DATA_URL_CHARS) {
    throw new Error('الصورة كبيرة جداً حتى بعد التصغير. اختر صورة أبسط أو اقصّ جزءاً منها ثم أعد المحاولة.');
  }
  return dataUrl;
}

/**
 * صورة سؤال الامتحان — تُصغَّر بنفس مسار `prepareImage` (≤800 بكسل، JPEG، data URL)
 * لكن بميزانية أصغر بكتير: كل أسئلة الامتحان بتتحمّل مرة واحدة، فالصورة لازم
 * تفضل تحت MAX_QUESTION_IMAGE_CHARS (~180 كيلوبايت) — ولو لسه كبيرة بنُنزّل الجودة
 * تدريجياً قبل ما نرفض. الرسائل عربية واضحة.
 */
export async function prepareQuestionImage(file: File): Promise<string> {
  const type = file.type.toLowerCase();
  const extensionOk = /\.(jpe?g|png|webp)$/i.test(file.name);
  if (!ALLOWED_IMAGE_TYPES.includes(type) && !(type === '' && extensionOk)) {
    throw new Error('يُرجى اختيار صورة بصيغة JPG أو PNG أو WEBP فقط.');
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    throw new Error('حجم الصورة كبير جداً (الحد الأقصى 12 ميجابايت). اختر صورة أصغر.');
  }
  const image = await loadImage(file);
  if (!image.naturalWidth || !image.naturalHeight) {
    throw new Error('تعذّر قراءة الصورة. تأكد أن الملف صورة صحيحة.');
  }

  const scale = Math.min(1, MAX_IMAGE_WIDTH / image.naturalWidth);
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('المتصفح لا يدعم معالجة الصور.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);

  for (const quality of [IMAGE_JPEG_QUALITY, 0.65, 0.5, 0.4]) {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (!dataUrl.startsWith('data:image/jpeg;base64,')) {
      throw new Error('تعذّر تجهيز الصورة. جرّب صورة أخرى.');
    }
    if (dataUrl.length <= MAX_QUESTION_IMAGE_CHARS) return dataUrl;
  }
  throw new Error(
    'صورة السؤال كبيرة جداً حتى بعد الضغط. جرّب صورة أصغر أو أوضح، أو اكتفي بنص السؤال.',
  );
}

/**
 * يحوّل صورة الإيصال إلى data URL مضغوط يُحفظ داخل طلب الدفع نفسه.
 * حدّ حجم المستند في Firestore هو 1 ميجابايت، لذلك نضغط الصورة ونتحقق من الطول النهائي.
 */
export async function prepareReceipt(file: File): Promise<string> {
  const type = file.type.toLowerCase();
  const extensionOk = /\.(jpe?g|png|webp)$/i.test(file.name);
  if (!ALLOWED_IMAGE_TYPES.includes(type) && !(type === '' && extensionOk)) {
    throw new Error('يُرجى اختيار صورة الإيصال بصيغة JPG أو PNG أو WEBP فقط.');
  }
  if (file.size > MAX_RECEIPT_BYTES) throw new Error('حجم الصورة أكبر من 3 ميجابايت.');

  // نبدأ من دقة أوضح لأن لقطة الشاشة تحتاج قراءة الأرقام، ثم نُنزل تدريجياً حتى تدخل في حدّ المستند
  const attempts: CompressOptions[] = [
    { maxWidth: 1400, maxHeight: 1400, quality: 0.72 },
    { maxWidth: 1100, maxHeight: 1100, quality: 0.6 },
    { maxWidth: 900, maxHeight: 900, quality: 0.55 },
    { maxWidth: 700, maxHeight: 700, quality: 0.45 },
  ];

  let dataUrl = '';
  for (const options of attempts) {
    dataUrl = await blobToDataUrl(await compressImage(file, options));
    // نحفظ الإيصال كـ data URL ولا نقبل أي رابط آخر — والقواعد ترفض غير صور jpeg/png/webp كذلك
    if (isImageDataUrl(dataUrl) && dataUrl.length <= MAX_RECEIPT_DATA_URL_CHARS) return dataUrl;
  }
  throw new Error('الصورة كبيرة جداً حتى بعد الضغط. اختر صورة أصغر أو أعد تصوير الإيصال.');
}
