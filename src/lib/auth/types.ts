import type { Unsubscribe } from '@/lib/db/types';

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
}

export interface AuthAdapter {
  readonly currentUser: AuthUser | null;
  onAuthStateChanged(callback: (user: AuthUser | null) => void): Unsubscribe;
  signIn(email: string, password: string): Promise<AuthUser>;
  register(email: string, password: string, displayName: string): Promise<AuthUser>;
  signOut(): Promise<void>;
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
  'auth/weak-password': 'كلمة المرور ضعيفة. استخدم 8 أحرف على الأقل.',
  'auth/too-many-requests': 'تم تجاوز عدد المحاولات المسموح. انتظر قليلاً ثم حاول مرة أخرى.',
  'auth/network-request-failed': 'تعذّر الاتصال بالإنترنت. تحقّق من الشبكة وحاول مرة أخرى.',
  'auth/user-disabled': 'تم تعطيل هذا الحساب. تواصل مع إدارة المنصة.',
  'auth/requires-recent-login': 'يرجى تسجيل الدخول مرة أخرى لإتمام هذا الإجراء.',
  'auth/missing-password': 'أدخل كلمة المرور.',
  'auth/demo-unsupported': 'وضع المعاينة لا يرسل رسائل بريد إلكتروني. اربط Firebase لتفعيل استعادة كلمة المرور.',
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
