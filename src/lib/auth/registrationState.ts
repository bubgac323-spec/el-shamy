/**
 * علم بسيط إن فيه تسجيل بيتعمل دلوقتي.
 *
 * إنشاء حساب الـ Auth بيخلي الحارس العام (GuestRoute) يحوّل الصفحة للوحة الطالب،
 * ولو التسجيل فشل بعد كده (رقم محجوز) بنمسح الحساب تاني فيروح الحارس المحمي على /login.
 * في الحالتين الطالب بيتنقل من نموذج التسجيل قبل ما يشوف رسالة الخطأ.
 * طول ما التسجيل شغال بنمنع التحويلين، فالطالب يفضل على النموذج ويشوف الرسالة.
 */
let registering = false;

export function beginRegistration(): void {
  registering = true;
}

export function endRegistration(): void {
  registering = false;
}

export function isRegistering(): boolean {
  return registering;
}
