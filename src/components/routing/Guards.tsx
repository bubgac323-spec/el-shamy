import type { ReactNode } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { PageLoader } from '@/components/ui';
import SessionErrorScreen from './SessionError';
import { isRegistering } from '@/lib/auth/registrationState';

/** صفحات الطلاب: تتطلب تسجيل الدخول وملفاً محمّلاً */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, profile, loading, profileError } = useAuth();
  const location = useLocation();

  if (loading) return <PageLoader label="جاري التحقق من الجلسة..." />;
  // تسجيل جديد جارٍ: الحساب موجود للحظة قبل ما يتأكد، ما نطردهوش لصفحة الدخول في النص.
  if (isRegistering()) return <PageLoader label="جاري إنشاء الحساب..." />;
  // فشل تحميل الملف: نعرض الكود الحقيقي بدل إخراج المستخدم وتحويله لصفحة الدخول
  if (profileError) return <SessionErrorScreen />;
  // مستخدم مسجّل وملفه لسه بيوصل: نستنى شوية بدل ما نطرده لصفحة الدخول،
  // لأن ده كان بيحوّل زائر صفحة عامة لصفحة دخول من غير ما يطلبها.
  if (user && !profile) return <PageLoader label="جاري تجهيز حسابك..." />;
  if (!user || !profile) {
    const redirect = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?redirect=${encodeURIComponent(redirect)}`} replace />;
  }
  return <>{children}</>;
}

/** لوحة الأدمن: محمية بدور admin في Firestore (حقل role) */
export function AdminRoute({ children }: { children: ReactNode }) {
  const { user, profile, loading, isAdmin, profileError } = useAuth();

  if (loading) return <PageLoader label="جاري التحقق من الصلاحيات..." />;
  if (isRegistering()) return <PageLoader label="جاري إنشاء الحساب..." />;
  if (profileError) return <SessionErrorScreen />;
  if (user && !profile) return <PageLoader label="جاري تجهيز حسابك..." />;
  if (!user || !profile) return <Navigate to="/login?redirect=%2Fadmin" replace />;
  if (!isAdmin) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

const GUEST_PATHS = ['/login', '/register'];

/**
 * صفحات الدخول والتسجيل: تُحوّل المستخدم المسجّل إلى لوحته — أو إلى الصفحة التي طلبها (?redirect=).
 *
 * حالة الراوتر تتأخر أحياناً عن عنوان المتصفح أثناء الانتقال (transition)، لذلك نقرأ العنوان من المتصفح:
 *  • ما زال على صفحة ضيف  → نوجّهه إلى ?redirect= أو إلى لوحته.
 *  • غادرها بالفعل        → لا نعيد التوجيه (الراوتر سيلحق بالعنوان الجديد).
 */
export function GuestRoute({ children }: { children: ReactNode }) {
  const { user, profile, loading, isAdmin, profileError } = useAuth();
  const [searchParams] = useSearchParams();

  // الصفحات العامة مش بتستنى Firebase: بتترسم فوراً، والتحويل بيحصل بس لما نعرف إن فيه مستخدم داخل.
  // الانتظار هنا كان بيخلي الزائر يشوف «جاري التحقق من الجلسة» لثواني قبل ما يشوف الفورم.
  if (loading) return <>{children}</>;
  // تسجيل جديد جارٍ: نفضل على النموذج بدل ما نحول للوحة الطالب ونبلع رسالة الخطأ.
  if (isRegistering()) return <>{children}</>;
  if (user && profileError) return <SessionErrorScreen />;
  if (user && profile) {
    const current = typeof window === 'undefined' ? null : window.location;
    const onGuestPage = current ? GUEST_PATHS.includes(current.pathname) : true;
    const redirect = current ? new URLSearchParams(current.search).get('redirect') : searchParams.get('redirect');
    const safeRedirect = redirect && redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : null;
    if (onGuestPage) return <Navigate to={safeRedirect ?? (isAdmin ? '/admin' : '/dashboard')} replace />;
  }
  return <>{children}</>;
}
