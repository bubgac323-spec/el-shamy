import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { PageLoader } from '@/components/ui';

/** صفحات الطلاب: تتطلب تسجيل الدخول وملفاً محمّلاً */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, profile, loading } = useAuth();
  const location = useLocation();

  if (loading) return <PageLoader label="جاري التحقق من الجلسة..." />;
  if (!user || !profile) {
    const redirect = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?redirect=${encodeURIComponent(redirect)}`} replace />;
  }
  return <>{children}</>;
}

/** لوحة الأدمن: محمية بدور admin في Firestore (حقل role) */
export function AdminRoute({ children }: { children: ReactNode }) {
  const { user, profile, loading, isAdmin } = useAuth();

  if (loading) return <PageLoader label="جاري التحقق من الصلاحيات..." />;
  if (!user || !profile) return <Navigate to="/login?redirect=%2Fadmin" replace />;
  if (!isAdmin) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

/** صفحات الدخول والتسجيل: تُحوّل المستخدم المسجّل إلى لوحته */
export function GuestRoute({ children }: { children: ReactNode }) {
  const { user, profile, loading, isAdmin } = useAuth();

  if (loading) return <PageLoader label="جاري التحقق من الجلسة..." />;
  if (user && profile) return <Navigate to={isAdmin ? '/admin' : '/dashboard'} replace />;
  return <>{children}</>;
}
