import { backend } from '@/lib/backend';
import { createUserProfile, type ProfileInput } from './users';
import type { AuthUser, GoogleSignInResult } from '@/lib/auth/types';
import { detectInAppBrowser } from '@/lib/webview';
import { beginRegistration, endRegistration } from '@/lib/auth/registrationState';

/**
 * طبقة المصادقة: تجمع بين Firebase Auth وملف المستخدم في Firestore.
 * تدير أيضاً "المطالبة بالجهاز" عند كل تسجيل دخول جديد.
 */

/**
 * «مطالبة الجهاز» معلّقة لحد ما AuthContext يأكدها على مستند المستخدم.
 * بتتحفظ في sessionStorage كمان لأن الدخول بجوجل ممكن يعمل redirect ويرجع صفحة جديدة،
 * والذاكرة بتتصفّر وقتها — من غير كده الحساب هيتفتح من غير ربط بالجهاز.
 */
const PENDING_CLAIM_KEY = 'el-shamy:device-claim-pending';

function readSession(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

function markPendingClaim(): void {
  try {
    readSession()?.setItem(PENDING_CLAIM_KEY, '1');
  } catch {
    // تجاهل — الذاكرة كافية
  }
}

export function isClaimPending(): boolean {
  return readSession()?.getItem(PENDING_CLAIM_KEY) === '1';
}

export function consumePendingClaim(): boolean {
  const pending = isClaimPending();
  try {
    readSession()?.removeItem(PENDING_CLAIM_KEY);
  } catch {
    // تجاهل
  }
  return pending;
}

export interface RegisterInput extends ProfileInput {
  email: string;
  password: string;
}

export async function login(email: string, password: string): Promise<AuthUser> {
  markPendingClaim();
  try {
    return await backend.auth.signIn(email, password);
  } catch (error) {
    consumePendingClaim();
    throw error;
  }
}

export async function register(input: RegisterInput): Promise<AuthUser> {
  markPendingClaim();
  let user: AuthUser | null = null;
  beginRegistration();
  try {
    user = await backend.auth.register(input.email, input.password, input.name.trim());
    await createUserProfile(user.uid, user.email ?? input.email, input);
    return user;
  } catch (error) {
    consumePendingClaim();
    // ملف الطالب ما اتعملش (رقم محجوز مثلاً): بنمسح حساب الـ Auth اللي اتخلق قبل الحجز،
    // عشان ما يفضلش حساب ناقص بيقفل البريد، والطالب يشوف الرسالة ويجرّب تاني.
    if (user) await backend.auth.deleteCurrentUser().catch(() => undefined);
    throw error;
  } finally {
    endRegistration();
  }
}

/**
 * الدخول بجوجل. بترجّع:
 *  - unsupported: المتصفح WebView (واتساب/إنستجرام…) — من غير أي محاولة دخول
 *  - redirect: اتحوّل لصفحة جوجل، والـ AuthContext بيكمّل لما يرجع
 *  - success: دخل فعلاً
 * المطالبة بالجهاز بتتعلّم **قبل** أي محاولة عشان تفضل معلّقة بعد الـ redirect.
 */
export async function loginWithGoogle(): Promise<GoogleSignInResult> {
  if (detectInAppBrowser()) return { kind: 'unsupported', reason: 'webview' };
  markPendingClaim();
  try {
    const result = await backend.auth.signInWithGoogle();
    if (result.kind !== 'success') return result;
    return result;
  } catch (error) {
    const code = String((error as { code?: unknown })?.code ?? '');
    if (code === 'auth/operation-not-supported-in-this-environment') {
      return { kind: 'unsupported', reason: 'blocked' };
    }
    consumePendingClaim();
    throw error;
  }
}

/** استكمال الدخول بعد redirect (getRedirectResult) — يُستدعى مرة عند تحميل التطبيق */
export async function completeGoogleSignIn(): Promise<AuthUser | null> {
  const pending = isClaimPending();
  const user = await backend.auth.completeGoogleRedirect();
  // لو رجع مستخدم والـ claim مش معلّم (مثلاً فتح تاب جديد) نعلّمه لضمان ربط الجهاز
  if (user && !pending) markPendingClaim();
  return user;
}

export async function logout(): Promise<void> {
  consumePendingClaim();
  await backend.auth.signOut();
}

export async function sendPasswordReset(email: string): Promise<void> {
  await backend.auth.sendPasswordReset(email);
}
