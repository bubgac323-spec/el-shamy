/**
 * كشف متصفحات التطبيقات (WebView) — واتساب، إنستجرام، فيسبوك، ماسنجر…
 *
 * جوجل بترفض تسجيل الدخول من WebView بكود `disallowed_useragent`، فبنكشفها
 * **قبل** أي محاولة دخول ونعرض رسالة تفتح الصفحة في Chrome أو Safari.
 * (زر البريد وكلمة المرور بيفضل شغال عادي في نفس المتصفح.)
 */

const IN_APP_UA = /(FBAN|FBAV|FB_IAB|Instagram|Line\/|Twitter|TikTok|Snapchat|WhatsApp|MicroMessenger|GSA\/|; wv\)|WebView|Electron)/i;

export type WebViewKind = 'whatsapp' | 'instagram' | 'facebook' | 'other';

/** يرجّع نوع التطبيق لو المتصفح جوه تطبيق، أو null لو متصفح عادي */
export function detectInAppBrowser(userAgent?: string): WebViewKind | null {
  const ua = userAgent ?? (typeof navigator === 'undefined' ? '' : navigator.userAgent);
  if (!ua || !IN_APP_UA.test(ua)) return null;
  if (/WhatsApp/i.test(ua)) return 'whatsapp';
  if (/Instagram/i.test(ua)) return 'instagram';
  if (/(FBAN|FBAV|FB_IAB|Messenger)/i.test(ua)) return 'facebook';
  return 'other';
}

/** رسالة موحّدة للطالب: افتح الصفحة في متصفح حقيقي عشان تقدر تدخل بجوجل */
export const WEBVIEW_GOOGLE_MESSAGE =
  'الدخول بجوجل مش شغال جوه تطبيق واتساب/فيسبوك/إنستجرام. افتح الصفحة في Chrome أو Safari عشان تقدر تدخل بجوجل — أو سجّل دخولك بالبريد وكلمة المرور.';
