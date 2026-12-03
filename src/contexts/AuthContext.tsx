import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { backend, isDemoMode } from '@/lib/backend';
import { consumePendingClaim, isClaimPending, logout } from '@/services/auth';
import { ensureAdminClaim } from '@/services/adminSetup';
import { startAutoGrader } from '@/services/grading';
import { claimDevice, subscribeUser } from '@/services/users';
import { getDeviceId } from '@/lib/device';
import { getErrorMessage } from '@/lib/errors';
import { useToast } from './ToastContext';
import type { AuthUser } from '@/lib/auth/types';
import type { AppUser } from '@/types/models';

interface AuthContextValue {
  user: AuthUser | null;
  profile: AppUser | null;
  loading: boolean;
  isAdmin: boolean;
  /** رسالة تظهر بعد تسجيل خروج إجباري (جهاز آخر / حظر / إعادة تعيين الجهاز) */
  notice: string | null;
  clearNotice: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * يدير الجلسة وملف المستخدم وسياسة "جهاز واحد لكل حساب":
 *  - عند كل تسجيل دخول جديد يُسجَّل معرّف هذا الجهاز في Firestore.
 *  - أي جهاز آخر يفتح الحساب يُخرَج تلقائياً مع رسالة واضحة.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const toast = useToast();
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    let unsubscribeProfile: (() => void) | null = null;
    let missingTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const clearMissingTimer = () => {
      if (missingTimer) {
        clearTimeout(missingTimer);
        missingTimer = null;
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

    const handleProfile = async (uid: string, data: AppUser | null) => {
      if (disposed) return;

      if (!data) {
        // أثناء التسجيل الملف لم يُنشأ بعد — ننتظر قليلاً ثم نخرج
        clearMissingTimer();
        missingTimer = setTimeout(() => {
          void forceSignOut('تعذّر تحميل بيانات الحساب. سجّل الدخول مرة أخرى.');
        }, 8000);
        return;
      }
      clearMissingTimer();

      if (data.blocked) {
        await forceSignOut('تم حظر هذا الحساب. تواصل مع إدارة المنصة.');
        return;
      }

      const localDeviceId = getDeviceId();
      if (isClaimPending()) {
        consumePendingClaim();
        if (data.deviceId !== localDeviceId) {
          try {
            await claimDevice(uid);
          } catch (error) {
            await forceSignOut(getErrorMessage(error, 'تعذّر تسجيل الدخول على هذا الجهاز.'));
          }
          return; // اللقطة التالية ستكمل الإعداد
        }
      } else if (data.deviceId !== localDeviceId) {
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
      clearMissingTimer();
      setUser(authUser);

      if (!authUser) {
        setProfile(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      unsubscribeProfile = subscribeUser(
        authUser.uid,
        (data) => {
          void handleProfile(authUser.uid, data);
        },
        (error) => {
          void forceSignOut(getErrorMessage(error, 'تعذّر تحميل بيانات الحساب.'));
        },
      );
    });

    return () => {
      disposed = true;
      mounted.current = false;
      clearMissingTimer();
      unsubscribeAuth();
      unsubscribeProfile?.();
    };
  }, [toast]);

  // التصحيح التلقائي ونقاط الحضور يعملان من متصفح المستر (بدون Cloud Functions).
  // في وضع المعاينة يُفترض أن المستر متصل دائماً، فيعمل التصحيح لأي زائر.
  const isGrader = isDemoMode || profile?.role === 'admin';
  useEffect(() => {
    if (!isGrader) return;
    return startAutoGrader();
  }, [isGrader]);

  // حساب مشرف موجود مسبقاً (ترقية يدوية): نثبّت حجز المشرف الأول حتى لا يفعّله حساب آخر من /setup
  const adminUid = profile?.role === 'admin' ? profile.uid : null;
  useEffect(() => {
    if (!adminUid) return;
    void ensureAdminClaim(adminUid).catch(() => undefined);
  }, [adminUid]);

  const clearNotice = useCallback(() => setNotice(null), []);

  const signOut = useCallback(async () => {
    setNotice(null);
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
      signOut,
    }),
    [user, profile, loading, notice, clearNotice, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth يجب أن يُستخدم داخل AuthProvider');
  return context;
}
