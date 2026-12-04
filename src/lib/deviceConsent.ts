/**
 * موافقة «الحساب مربوط بجهاز واحد» — تتحفظ في localStorage على جهاز الطالب نفسه
 * (مش في مستند المستخدم، لأنها موافقة الجهاز لا موافقة الحساب).
 *
 * تظهر في صفحة التسجيل (checkbox إلزامي) وقبل أول دخول بجوجل، وبعد كده
 * إعادة تسجيل الدخول من نفس الجهاز مش بتطلبها تاني.
 */

export const DEVICE_CONSENT_KEY = 'el-shamy:device-consent';

/** نص الموافقة — مستخدم واحد في التسجيل وقبل جوجل عشان يفضل متطابق */
export const DEVICE_CONSENT_TEXT =
  'حسابك مربوط بجهاز واحد فقط. لو دخلت من جهاز تاني الحساب مش هيفتح عليه، ولازم المستر يعمل «إعادة تعيين الجهاز» من صفحة الطلاب عشان تدخل من الجهاز الجديد.';

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function hasDeviceConsent(): boolean {
  try {
    return storage()?.getItem(DEVICE_CONSENT_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveDeviceConsent(): void {
  try {
    storage()?.setItem(DEVICE_CONSENT_KEY, '1');
  } catch {
    // تجاهل — التخزين مقفول (خصوصية المتصفح)؛ الموافقة هتتطلب تاني
  }
}

export function consumeDeviceConsent(): void {
  saveDeviceConsent();
}
