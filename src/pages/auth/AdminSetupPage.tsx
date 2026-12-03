import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, ShieldCheck, UserCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useAsync } from '@/hooks/useAsync';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { claimFirstAdmin, getAdminClaim, isBootstrapEmailAllowed } from '@/services/adminSetup';
import { getErrorMessage } from '@/lib/errors';
import { Alert, Button, ButtonLink, Card, LoadingBlock } from '@/components/ui';

/**
 * إعداد حساب المشرف الأول من داخل الموقع — بدون أي خطوة في Firebase Console.
 * أول حساب يضغط «تفعيل» وهو مسجّل الدخول يصبح مشرفاً، وبعدها تُغلق الصفحة.
 */
export default function AdminSetupPage() {
  const { user, profile, isAdmin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { data: claim, loading, error, reload } = useAsync(getAdminClaim, []);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  // بعد التفعيل ننتظر أن يُقرأ الدور الجديد (admin) من ملف المستخدم ثم نفتح لوحة التحكم
  useEffect(() => {
    if (done && isAdmin) navigate('/admin', { replace: true });
  }, [done, isAdmin, navigate]);

  useDocumentMeta({
    title: 'إعداد حساب المشرف',
    description: 'تفعيل حساب المشرف الأول للمنصة.',
    noIndex: true,
  });

  const handleClaim = async () => {
    if (!user) return;
    setBusy(true);
    setServerError(null);
    try {
      await claimFirstAdmin(user.uid);
      toast.success('تم تفعيل حساب المشرف. مرحباً بك في لوحة التحكم.');
      setDone(true);
    } catch (err) {
      setServerError(getErrorMessage(err, 'تعذّر تفعيل حساب المشرف.'));
      reload();
    } finally {
      setBusy(false);
    }
  };

  const allowed = isBootstrapEmailAllowed(user?.email);

  return (
    <div className="container-app py-12 sm:py-16">
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-gold-400/40 bg-gold-500/10 px-3.5 py-1.5 text-xs font-bold text-gold-700 dark:text-gold-300">
            <ShieldCheck className="h-4 w-4" aria-hidden />
            إعداد لمرة واحدة
          </span>
          <h1 className="mt-4 text-2xl font-black sm:text-3xl">إعداد حساب المشرف</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            هذه الصفحة تُفعّل أول حساب مشرف للمنصة. تُغلق تلقائياً بعد أول استخدام، وبعدها تُدار حسابات المشرفين من
            لوحة التحكم ← الإعدادات.
          </p>
        </div>

        {loading && !claim ? (
          <LoadingBlock rows={3} />
        ) : (
          <>
            {error && (
              <Alert variant="warning" title="تعذّر قراءة حالة الإعداد">
                {error}
              </Alert>
            )}
            {serverError && <Alert variant="error">{serverError}</Alert>}

            {done ? (
              <Card className="space-y-4 p-6">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                  <div>
                    <h2 className="text-lg font-extrabold">تم تفعيل حساب المشرف</h2>
                    <p className="mt-1 text-sm text-muted">جاري فتح لوحة التحكم…</p>
                  </div>
                </div>
                <ButtonLink to="/admin" variant="gold">
                  فتح لوحة التحكم
                </ButtonLink>
              </Card>
            ) : claim?.claimed ? (
              <Card className="space-y-4 p-6">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                  <div>
                    <h2 className="text-lg font-extrabold">تم إعداد حساب المشرف بالفعل</h2>
                    <p className="mt-1 text-sm text-muted">
                      {isAdmin
                        ? 'أنت مسجّل الدخول بحساب المشرف.'
                        : 'سجّل الدخول بحساب المشرف للوصول إلى لوحة التحكم.'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-3">
                  {isAdmin ? (
                    <ButtonLink to="/admin" variant="gold">
                      فتح لوحة التحكم
                    </ButtonLink>
                  ) : user ? (
                    <ButtonLink to="/dashboard" variant="gold">
                      العودة إلى لوحة الطالب
                    </ButtonLink>
                  ) : (
                    <ButtonLink to="/login" variant="gold">
                      تسجيل الدخول
                    </ButtonLink>
                  )}
                </div>
              </Card>
            ) : !user ? (
              <Card className="space-y-5 p-6">
                <h2 className="text-lg font-extrabold">الخطوات</h2>
                <ol className="space-y-3 text-sm leading-relaxed">
                  <li className="flex gap-3">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gold-500/20 text-xs font-black text-gold-700 dark:text-gold-300">
                      1
                    </span>
                    <span>
                      أنشئ حسابك من صفحة <Link to="/register" className="font-bold text-gold-700 hover:underline dark:text-gold-300">إنشاء حساب</Link> — أو سجّل الدخول إن كان لديك حساب.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gold-500/20 text-xs font-black text-gold-700 dark:text-gold-300">
                      2
                    </span>
                    <span>ارجع إلى هذه الصفحة واضغط «تفعيل هذا الحساب كمشرف».</span>
                  </li>
                  <li className="flex gap-3">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gold-500/20 text-xs font-black text-gold-700 dark:text-gold-300">
                      3
                    </span>
                    <span>ستُفتح لوحة التحكم مباشرة — أضف الكورسات والإعدادات من هناك.</span>
                  </li>
                </ol>
                <div className="flex flex-wrap gap-3">
                  <ButtonLink to="/register" variant="gold">
                    إنشاء حساب جديد
                  </ButtonLink>
                  <ButtonLink to="/login?redirect=/setup" variant="outline">
                    تسجيل الدخول
                  </ButtonLink>
                </div>
              </Card>
            ) : isAdmin ? (
              <Card className="space-y-4 p-6">
                <h2 className="text-lg font-extrabold">حسابك مشرف بالفعل</h2>
                <p className="text-sm text-muted">افتح لوحة التحكم مباشرة.</p>
                <ButtonLink to="/admin" variant="gold">
                  فتح لوحة التحكم
                </ButtonLink>
              </Card>
            ) : allowed ? (
              <Card className="space-y-5 p-6">
                <div className="flex items-start gap-3">
                  <UserCheck className="mt-0.5 h-6 w-6 shrink-0 text-gold-600 dark:text-gold-300" aria-hidden />
                  <div>
                    <h2 className="text-lg font-extrabold">جاهز للتفعيل</h2>
                    <p className="mt-1 text-sm text-muted">
                      سيتم ترقية هذا الحساب إلى مشرف — وهو أول حساب يفعّل الصفحة. لا يمكن التراجع إلا من لوحة التحكم.
                    </p>
                  </div>
                </div>
                <dl className="grid gap-2 rounded-2xl border border-line bg-surface-2/60 p-4 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-muted">الاسم</dt>
                    <dd className="font-bold">{profile?.name ?? '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">البريد الإلكتروني</dt>
                    <dd className="font-bold" dir="ltr">
                      {user.email ?? '—'}
                    </dd>
                  </div>
                </dl>
                <Button variant="gold" size="lg" loading={busy} onClick={() => void handleClaim()}>
                  تفعيل هذا الحساب كمشرف
                </Button>
              </Card>
            ) : (
              <Alert variant="error" title="هذا البريد غير مسموح له بالتفعيل">
                سجّل الدخول بالحساب المخصص للمشرف ثم أعد المحاولة.
              </Alert>
            )}
          </>
        )}
      </div>
    </div>
  );
}
