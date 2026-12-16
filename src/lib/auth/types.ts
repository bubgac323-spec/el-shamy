import type { Unsubscribe } from '@/lib/db/types';

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
}

/** نتيجة محاولة الدخول بجوجل */
export type GoogleSignInResult =
  | { kind: 'success'; user: AuthUser }
  /** اتحوّل لصفحة جوجل — الحساب هيكمل بعد الرجوع عبر completeGoogleRedirect */
  | { kind: 'redirect' }
  /** المتصفح جوه تطبيق (واتساب/إنستجرام/فيسبوك) — جوجل بيرفض disallowed_useragent */
  | { kind: 'unsupported'; reason: 'webview' | 'blocked' };

export interface AuthAdapter {
  readonly currentUser: AuthUser | null;
  onAuthStateChanged(callback: (user: AuthUser | null) => void): Unsubscribe;
  signIn(email: string, password: string): Promise<AuthUser>;
  /** الدخول بجوجل — popup مع fallback تلقائي لـ redirect لو المتصفح منع */
  signInWithGoogle(): Promise<GoogleSignInResult>;
  /** استكمال الدخول بعد redirect (يُستدعى مرة عند تحميل التطبيق، ويرجع null لو مفيش) */
  completeGoogleRedirect(): Promise<AuthUser | null>;
  register(email: string, password: string, displayName: string): Promise<AuthUser>;
  signOut(): Promise<void>;
  /** حذف حساب الـ Auth الحالي — يُستخدم للتراجع لو فشل إنشاء ملف الطالب بعد التسجيل */
  deleteCurrentUser(): Promise<void>;
  sendPasswordReset(email: string): Promise<void>;
  updateDisplayName(name: string): Promise<void>;
}

export class AuthError extends Error {
  readonly code: string;

  constructor(code: string, message?: string) {
    super(message ?? code);
    this.name = 'AuthError';
    this.code = code;
  }
}

const AUTH_MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  'auth/invalid-login-credentials': 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  'auth/user-not-found': 'لا يوجد حساب مسجّل بهذا البريد الإلكتروني.',
  'auth/wrong-password': 'كلمة المرور غير صحيحة.',
  'auth/invalid-email': 'صيغة البريد الإلكتروني غير صحيحة.',
  'auth/email-already-in-use': 'هذا البريد الإلكتروني مسجّل بالفعل. جرّب تسجيل الدخول.',
  'auth/phone-taken': 'الرقم ده مستخدم بالفعل في حساب تاني على المنصة. جرّب تسجيل الدخول بحسابك.',
  'auth/weak-password': 'كلمة المرور ضعيفة. استخدم 8 أحرف على الأقل.',
  'auth/too-many-requests': 'تم تجاوز عدد المحاولات المسموح. انتظر قليلاً ثم حاول مرة أخرى.',
  'auth/network-request-failed': 'تعذّر الاتصال بالإنترنت. تحقّق من الشبكة وحاول مرة أخرى.',
  'auth/user-disabled': 'تم تعطيل هذا الحساب. تواصل مع إدارة المنصة.',
  'auth/requires-recent-login': 'يرجى تسجيل الدخول مرة أخرى لإتمام هذا الإجراء.',
  'auth/missing-password': 'أدخل كلمة المرور.',
  'auth/demo-unsupported': 'وضع المعاينة لا يرسل رسائل بريد إلكتروني. اربط Firebase لتفعيل استعادة كلمة المرور.',
  'auth/account-exists-with-different-credential':
    'البريد ده مسجّل قبل كده بباسورد. سجّل دخول بالبريد وكلمة المرور، وبعدها تقدر تربط جوجل.',
  'auth/popup-blocked': 'المتصفح منع نافذة جوجل. جرّب تاني أو افتح الصفحة في Chrome أو Safari.',
  'auth/cancelled-popup-request': 'اتلغى طلب الدخول بجوجل. جرّب تاني.',
  'auth/popup-closed-by-user': 'قفلت نافذة جوجل قبل ما تخلّص الدخول. جرّب تاني.',
  'auth/operation-not-allowed':
    'الدخول بجوجل مش مفعّل حالياً. المستر لازم يفعّل Google في Firebase Console (Authentication ← Sign-in method).',
  'auth/unauthorized-domain':
    'الدومين ده مش مسجّل في Firebase. المستر لازم يضيفه في Authentication ← Settings ← Authorized domains.',
  'auth/network-request-failed-google': 'تعذّر الاتصال بجوجل. تحقّق من النت وحاول تاني.',
};

/** يحوّل أخطاء Firebase Auth إلى رسالة عربية واضحة */
export function getAuthErrorMessage(error: unknown): string {
  if (error instanceof AuthError) {
    return error.message || AUTH_MESSAGES[error.code] || 'حدث خطأ أثناء المصادقة.';
  }
  if (error && typeof error === 'object' && 'code' in error) {
    const code = String((error as { code: unknown }).code);
    return AUTH_MESSAGES[code] ?? 'حدث خطأ أثناء المصادقة. حاول مرة أخرى.';
  }
  return 'حدث خطأ غير متوقع. حاول مرة أخرى.';
}
