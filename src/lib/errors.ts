import { getAuthErrorMessage } from './auth/types';

const FIRESTORE_MESSAGES: Record<string, string> = {
  'permission-denied': 'ليست لديك صلاحية لتنفيذ هذا الإجراء.',
  'not-found': 'العنصر المطلوب غير موجود أو تم حذفه.',
  unavailable: 'تعذّر الاتصال بالخادم. تحقّق من اتصالك بالإنترنت وحاول مرة أخرى.',
  'resource-exhausted': 'الخدمة مزدحمة الآن. انتظر لحظات ثم حاول مرة أخرى.',
  'failed-precondition': 'تعذّر إتمام الطلب. حدّث الصفحة وحاول مرة أخرى.',
  'already-exists': 'هذا العنصر موجود بالفعل.',
  cancelled: 'تم إلغاء العملية.',
  'deadline-exceeded': 'استغرق الطلب وقتاً طويلاً. حاول مرة أخرى.',
  unauthenticated: 'يرجى تسجيل الدخول للمتابعة.',
  'invalid-argument': 'البيانات المُرسلة غير صحيحة.',
};

const STORAGE_MESSAGES: Record<string, string> = {
  'storage/unauthorized': 'ليست لديك صلاحية للوصول إلى هذا الملف.',
  'storage/object-not-found': 'الملف غير موجود.',
  'storage/canceled': 'تم إلغاء رفع الملف.',
  'storage/retry-limit-exceeded': 'انقطع الاتصال أثناء رفع الملف. حاول مرة أخرى.',
  'storage/quota-exceeded': 'مساحة التخزين ممتلئة. تواصل مع إدارة المنصة.',
  'storage/invalid-format': 'صيغة الملف غير مدعومة.',
};

function errorCode(error: unknown): string | null {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = String((error as { code: unknown }).code);
    return code || null;
  }
  return null;
}

/** كود الخطأ الحقيقي من Firebase (مثل permission-denied) — يُعرض كما هو لتشخيص أخطاء الصلاحيات */
export function getErrorCode(error: unknown): string | null {
  return errorCode(error);
}

/** الرسالة العربية + الكود الحقيقي بين قوسين */
export function getErrorMessageWithCode(error: unknown, fallback?: string): string {
  const message = getErrorMessage(error, fallback);
  const code = errorCode(error);
  return code ? `${message} (${code})` : message;
}

/**
 * العنصر غير متاح لهذا المستخدم (غير موجود أو لا يملك صلاحية قراءته).
 * يُعامل كحالة فارغة ودّية في الصفحات بدل رسالة خطأ.
 */
export function isUnavailableError(error: unknown): boolean {
  const code = errorCode(error);
  return code === 'permission-denied' || code === 'not-found';
}

/** يحوّل أي خطأ من Firebase إلى رسالة عربية واضحة للمستخدم */
export function getErrorMessage(error: unknown, fallback = 'حدث خطأ غير متوقع. حاول مرة أخرى.'): string {
  const code = errorCode(error);
  if (code) {
    if (code.startsWith('auth/')) return getAuthErrorMessage(error);
    if (code.startsWith('storage/')) return STORAGE_MESSAGES[code] ?? fallback;
    if (FIRESTORE_MESSAGES[code]) return FIRESTORE_MESSAGES[code];
  }
  if (error instanceof Error && error.message && /[\u0600-\u06FF]/.test(error.message)) {
    return error.message;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'أنت غير متصل بالإنترنت. تحقّق من الشبكة وحاول مرة أخرى.';
  }
  return fallback;
}
