import { STORAGE_KEYS } from './constants';
import { generateId } from './utils';

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/**
 * معرّف فريد وثابت للجهاز (يُحفظ في المتصفح).
 * يُستخدم لتطبيق سياسة "جهاز واحد لكل حساب".
 */
export function getDeviceId(): string {
  const store = storage();
  let id = store?.getItem(STORAGE_KEYS.deviceId) ?? null;
  if (!id) {
    id = `dev-${generateId(24)}`;
    store?.setItem(STORAGE_KEYS.deviceId, id);
  }
  return id;
}

function detectBrowser(ua: string): string {
  if (/SamsungBrowser/i.test(ua)) return 'Samsung Internet';
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/OPR\/|Opera/i.test(ua)) return 'Opera';
  if (/Firefox\//i.test(ua)) return 'Firefox';
  if (/Chrome\//i.test(ua)) return 'Chrome';
  if (/Safari\//i.test(ua)) return 'Safari';
  return 'متصفح';
}

function detectOs(ua: string): string {
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
  if (/Android/i.test(ua)) return 'Android';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Mac OS X|Macintosh/i.test(ua)) return 'macOS';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'نظام غير معروف';
}

/** وصف مقروء للجهاز يظهر للمستر في لوحة التحكم */
export function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'جهاز غير معروف';
  const ua = navigator.userAgent;
  return `${detectBrowser(ua)} على ${detectOs(ua)}`;
}
