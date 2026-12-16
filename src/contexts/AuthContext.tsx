import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { backend, isDemoMode } from '@/lib/backend';
import { completeGoogleSignIn, consumePendingClaim, isClaimPending, logout } from '@/services/auth';
import { claimDevice, ensureUserProfile, needsDeviceClaim, subscribeUser } from '@/services/users';
import { isRegistering } from '@/lib/auth/registrationState';
import { getDeviceId } from '@/lib/device';
import { getErrorCode, getErrorMessage } from '@/lib/errors';
import { useToast } from './ToastContext';
import { getAuthErrorMessage, type AuthUser } from '@/lib/auth/types';
import type { AppUser } from '@/types/models';

export interface ProfileIssue {
  /** رسالة عربية مختصرة */
  message: string;
  /** كود الخطأ الحقيقي من Firebase (مثل permission-denied) — يُعرض كما هو */
  code: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  profile: AppUser | null;
  loading: boolean;
  isAdmin: boolean;
  /** رسالة تظهر بعد تسجيل خروج إجباري (جهاز آخر / حظر / إعادة تعيين الجهاز) */
  notice: string | null;
  clearNotice: () => void;
  /** فشل تحميل أو إنشاء ملف الحساب — المستخدم يبقى مسجّل الدخول ويرى الكود الحقيقي */
  profileError: ProfileIssue | null;
  retryProfile: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** مهلة انتظار قبل إنشاء ملف مفقود (أول حدث من المستمع قد يكون من الذاكرة المؤقتة) */
const ENSURE_DELAY_MS = 1500;
/** مهلة احتياطية لو لم يصل المستند بعد محاولة الإنشاء */
const PROFILE_WAIT_MS = 8000;

/**
 * يدير الجلسة وملف المستخدم وسياسة "جهاز واحد لكل حساب":
 *  - عند كل تسجيل دخول جديد يُسجَّل معرّف هذا الجهاز في Firestore.
 *  - أي جهاز آخر يفتح الحساب يُخرَج تلقائياً مع رسالة واضحة.
 *  - حساب موجود في Firebase Authentication بلا مستند users/{uid} يُنشأ له ملف طالب تلقائياً.
 *  - فشل تحميل الملف لا يُخرج المستخدم: تظهر رسالة بالكود الحقيقي مع زر إعادة المحاولة.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<ProfileIssue | null>(null);
  const [attempt, setAttempt] = useState(0);
  const toast = useToast();

  // استكمال الدخول بجوجل بعد redirect: getRedirectResult لازم تُستدعى مرة عند التحميل،
  // والخطأ بيوصل للمستخدم بنفس رسالة popup (auth/account-exists-with-different-credential…)
  useEffect(() => {
    let active = true;
    void completeGoogleSignIn()
      .then((redirectUser) => {
        if (active && redirectUser) setNotice(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        toast.error(getAuthErrorMessage(error));
      });
    return () => {
      active = false;
    };
    // مرة واحدة عند تحميل التطبيق
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let unsubscribeProfile: (() => void) | null = null;
    let ensureTimer: ReturnType<typeof setTimeout> | null = null;
    let waitTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;
    let ensuring = false;
    let currentUid: string | null = null;

    const clearEnsureTimer = () => {
      if (ensureTimer) {
        clearTimeout(ensureTimer);
        ensureTimer = null;
      }
    };

    const clearWaitTimer = () => {
      if (waitTimer) {
        clearTimeout(waitTimer);
        waitTimer = null;
      }
    };

    const forceSignOut = async (message: string) => {
      if (disposed) return;
      setNotice(message);
      toast.error(message);
      setProfile(null);
      setUser(null);
      setLoading(false);
      try {
        await backend.auth.signOut();
      } catch {
        // الجلسة انتهت بالفعل
      }
    };

    /** فشل تحميل/إنشاء ملف الحساب: نعرض الكود الحقيقي ولا نُخرج المستخدم من جلسته */
    const failProfile = (error: unknown, fallback: string) => {
      if (disposed) return;
      clearEnsureTimer();
      clearWaitTimer();
      setProfileError({ message: getErrorMessage(error, fallback), code: getErrorCode(error) });
      setLoading(false);
    };

    /**
     * الحساب موجود في Firebase Authentication لكن بلا مستند users/{uid}:
     * نتحقق بقراءة مباشرة للمستند (بدون استعلام) ثم ننشئه داخل معاملة.
     */
    const ensureProfile = async (authUser: AuthUser) => {
      if (disposed || ensuring) return;
      // تسجيل جديد جارٍ: الملف بيتكتب في services/auth.register بعد حجز الرقم.
      // لو عملناه هنا الأول، الكتابة الحقيقية بتبقى تعديل على مستند موجود والقواعد بترفضه،
      // وفشل التسجيل بيسيب ملف يتيم في قائمة الطلاب.
      if (isRegistering()) return;
      ensuring = true;
      try {
        await ensureUserProfile(authUser);
        if (disposed || currentUid !== authUser.uid) return;
        // المستمع سيسلّم المستند الجديد؛ مهلة احتياطية لو لم يصل
        clearWaitTimer();
        waitTimer = setTimeout(() => {
          failProfile(null, 'تم تجهيز ملف الحساب لكن تعذّر تحميله. اضغط «إعادة المحاولة».');
        }, PROFILE_WAIT_MS);
      } catch (error) {
        if (disposed || currentUid !== authUser.uid) return;
        failProfile(error, 'تعذّر إنشاء ملف الحساب تلقائياً.');
      } finally {
        ensuring = false;
      }
    };

    const handleProfile = async (authUser: AuthUser, data: AppUser | null) => {
      if (disposed) return;

      if (!data) {
        // المستند غير موجود: قد يكون حدثاً من الذاكرة المؤقتة، أو حساباً بلا مستند users/{uid}
        clearEnsureTimer();
        ensureTimer = setTimeout(() => {
          void ensureProfile(authUser);
        }, ENSURE_DELAY_MS);
        return;
      }
      clearEnsureTimer();
      clearWaitTimer();
      setProfileError(null);

      if (data.blocked) {
        await forceSignOut('تم حظر هذا الحساب. تواصل مع إدارة المنصة.');
        return;
      }

      const localDeviceId = getDeviceId();
      if (data.role === 'admin') {
        // حساب المشرف لا يُقيَّد بجهاز: يدخل من أي متصفح (هاتف/لاب/سنتر)
        if (isClaimPending()) consumePendingClaim();
      } else if (isClaimPending()) {
        consumePendingClaim();
        // قفل الجهاز: الربط الذاتي مسموح فقط لأول مرة (مستند بلا جهاز).
        // أي جهاز آخر بعد ذلك لا يمكنه الاستيلاء على الحساب — الأدمن يعيد تعيين الجهاز.
        if (needsDeviceClaim(data)) {
          try {
            await claimDevice(authUser.uid);
          } catch (error) {
            await forceSignOut(getErrorMessage(error, 'تعذّر تسجيل الدخول على هذا الجهاز.'));
          }
          return; // اللقطة التالية ستكمل الإعداد
        }
        if (data.deviceId !== localDeviceId) {
          await forceSignOut('هذا الحساب مربوط بجهاز آخر. تواصل مع إدارة المنصة لإعادة تعيين الجهاز.');
          return;
        }
      } else if (data.deviceId !== localDeviceId) {
        // جهاز متغيّر بدون تسجيل دخول جديد = علامة على تلاعب محلي: لا نكمل الجلسة
        await forceSignOut(
          data.deviceId
            ? 'تم تسجيل دخولك من جهاز آخر. يمكنك تسجيل الدخول مرة أخرى من هذا الجهاز.'
            : 'تم إعادة تعيين جهازك من إدارة المنصة. سجّل الدخول مرة أخرى.',
        );
        return;
      }

      setProfile(data);
      setLoading(false);
    };

    const unsubscribeAuth = backend.auth.onAuthStateChanged((authUser) => {
      if (disposed) return;
      unsubscribeProfile?.();
      unsubscribeProfile = null;
      clearEnsureTimer();
      clearWaitTimer();
      currentUid = authUser?.uid ?? null;
      setUser(authUser);

      if (!authUser) {
        setProfile(null);
        setProfileError(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      unsubscribeProfile = subscribeUser(
        authUser.uid,
        (data) => {
          void handleProfile(authUser, data);
        },
        (error) => {
          failProfile(error, 'تعذّر تحميل بيانات الحساب.');
        },
      );
    });

    return () => {
      disposed = true;
      clearEnsureTimer();
      clearWaitTimer();
      unsubscribeAuth();
      unsubscribeProfile?.();
    };
  }, [toast, attempt]);

  // التصحيح التلقائي ونقاط الحضور يعملان من متصفح المستر (بدون Cloud Functions).
  // في وضع المعاينة يُفترض أن المستر متصل دائماً، فيعمل التصحيح لأي زائر.
  const isGrader = isDemoMode || profile?.role === 'admin';
  useEffect(() => {
    if (!isGrader) return;
    // بنحمّل التصحيح التلقائي عند الحاجة بس — مش جزء من تحميل أول صفحة
    let stop: (() => void) | undefined;
    let active = true;
    void import('@/services/grading').then(({ startAutoGrader }) => {
      if (!active) return;
      stop = startAutoGrader();
    });
    return () => {
      active = false;
      stop?.();
    };
  }, [isGrader]);

  // حساب مشرف موجود مسبقاً (ترقية يدوية): نثبّت حجز المشرف الأول حتى لا يفعّله حساب آخر من /setup
  const adminUid = profile?.role === 'admin' ? profile.uid : null;
  useEffect(() => {
    if (!adminUid) return;
    void import('@/services/adminSetup')
      .then(({ ensureAdminClaim }) => ensureAdminClaim(adminUid))
      .catch(() => undefined);
  }, [adminUid]);

  const clearNotice = useCallback(() => setNotice(null), []);

  const retryProfile = useCallback(() => {
    setProfileError(null);
    setProfile(null);
    setLoading(true);
    setAttempt((value) => value + 1);
  }, []);

  const signOut = useCallback(async () => {
    setNotice(null);
    setProfileError(null);
    await logout();
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      loading,
      isAdmin: profile?.role === 'admin',
      notice,
      clearNotice,
      profileError,
      retryProfile,
      signOut,
    }),
    [user, profile, loading, notice, clearNotice, profileError, retryProfile, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth يجب أن يُستخدم داخل AuthProvider');
  return context;
}
