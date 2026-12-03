import { LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card } from '@/components/ui';

/**
 * شاشة فشل تحميل ملف الحساب: تعرض الكود الحقيقي (مثل permission-denied) ولا تُخرج المستخدم.
 * تظهر مكان الصفحة المحمية بدل التحويل إلى تسجيل الدخول.
 */
export default function SessionErrorScreen() {
  const { profileError, retryProfile, signOut, user } = useAuth();
  if (!profileError) return null;

  return (
    <div className="container-app py-12 sm:py-16">
      <Card className="mx-auto max-w-xl space-y-5 p-6 sm:p-7">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-red-600 dark:text-red-400" aria-hidden />
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold sm:text-xl">تعذّر تحميل بيانات الحساب</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">{profileError.message}</p>
            <p className="mt-3 text-sm">
              كود الخطأ:{' '}
              <code dir="ltr" className="rounded-lg bg-surface-2 px-2 py-0.5 font-mono text-xs font-bold text-fg">
                {profileError.code ?? 'غير متوفر'}
              </code>
            </p>
            {user?.email && (
              <p className="mt-1.5 text-xs text-muted" dir="ltr">
                {user.email}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button variant="gold" onClick={retryProfile} icon={<RefreshCw className="h-4 w-4" aria-hidden />}>
            إعادة المحاولة
          </Button>
          <Button variant="outline" onClick={() => void signOut()} icon={<LogOut className="h-4 w-4" aria-hidden />}>
            تسجيل الخروج
          </Button>
        </div>

        <p className="text-xs leading-relaxed text-muted">
          لم يتم إخراجك من الحساب. إذا كان الكود <span dir="ltr" className="font-mono font-bold">permission-denied</span> فراجع قواعد
          Firestore ثم اضغط «إعادة المحاولة».
        </p>
      </Card>
    </div>
  );
}
