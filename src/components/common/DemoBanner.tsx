import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FlaskConical, LogIn, RefreshCcw, Smartphone, X } from 'lucide-react';
import { backend, isDemoMode } from '@/lib/backend';
import { DEMO_ADMIN, DEMO_STUDENT } from '@/lib/demo/seed';
import { login } from '@/services/auth';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { generateId } from '@/lib/utils';
import { getErrorMessage } from '@/lib/errors';
import { Button } from '@/components/ui';

const DISMISS_KEY = 'el-shamy:demo-banner-dismissed';

/**
 * شريط وضع المعاينة: يظهر فقط عند عدم ضبط Firebase.
 * يوفّر اختصارات لتجربة المنصة (دخول سريع، محاكاة جهاز آخر، إعادة ضبط البيانات).
 */
export function DemoBanner() {
  const { user, profile, isAdmin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (!isDemoMode || dismissed) return null;

  const quickLogin = async (email: string, password: string, destination: string) => {
    setBusy(true);
    try {
      await login(email, password);
      setOpen(false);
      navigate(destination);
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر تسجيل الدخول.'));
    } finally {
      setBusy(false);
    }
  };

  const simulateOtherDevice = async () => {
    if (!user) return;
    setBusy(true);
    try {
      await backend.db.updateDoc(backend.db.doc(`users/${user.uid}`), {
        deviceId: `other-${generateId(10)}`,
        deviceLabel: 'جهاز آخر (محاكاة)',
        deviceUpdatedAt: backend.db.serverTimestamp(),
      });
      setOpen(false);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const resetData = async () => {
    setBusy(true);
    try {
      const { store } = await import('@/lib/db/demoAdapter');
      store.reseed();
      window.location.href = '/';
    } catch (error) {
      toast.error(getErrorMessage(error));
      setBusy(false);
    }
  };

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // تجاهل
    }
  };

  return (
    <div className="fixed bottom-4 left-4 z-40">
      {open ? (
        <div className="w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-gold-300/60 bg-surface p-4 shadow-card animate-fade-up">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-gold-100 text-gold-700 dark:bg-gold-500/20 dark:text-gold-300">
                <FlaskConical className="h-4 w-4" aria-hidden />
              </span>
              <p className="text-sm font-extrabold">وضع المعاينة</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-1 text-muted hover:bg-surface-2" aria-label="طي اللوحة">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            البيانات تجريبية ومحفوظة محلياً على جهازك. عند إضافة مفاتيح Firebase في ملف <code className="font-mono">.env</code> يعمل الموقع على قاعدة البيانات الحقيقية.
          </p>

          <div className="mt-3 space-y-2">
            <Button
              variant="gold"
              size="sm"
              fullWidth
              loading={busy}
              icon={<LogIn className="h-4 w-4" aria-hidden />}
              onClick={() => void quickLogin(DEMO_STUDENT.email, DEMO_STUDENT.password, '/dashboard')}
            >
              دخول سريع كطالب
            </Button>
            <Button
              variant="outline"
              size="sm"
              fullWidth
              loading={busy}
              icon={<LogIn className="h-4 w-4" aria-hidden />}
              onClick={() => void quickLogin(DEMO_ADMIN.email, DEMO_ADMIN.password, '/admin')}
            >
              دخول سريع كأدمن
            </Button>
            {user && (
              <Button
                variant="subtle"
                size="sm"
                fullWidth
                loading={busy}
                icon={<Smartphone className="h-4 w-4" aria-hidden />}
                onClick={() => void simulateOtherDevice()}
              >
                محاكاة دخول من جهاز آخر
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              fullWidth
              loading={busy}
              icon={<RefreshCcw className="h-4 w-4" aria-hidden />}
              onClick={() => void resetData()}
            >
              إعادة ضبط البيانات التجريبية
            </Button>
          </div>

          {profile && (
            <p className="mt-3 border-t border-line pt-2 text-[11px] text-muted">
              أنت الآن: {profile.name} ({isAdmin ? 'أدمن' : 'طالب'})
            </p>
          )}
          <button type="button" onClick={dismiss} className="mt-2 w-full text-center text-[11px] font-semibold text-muted underline hover:text-fg">
            إخفاء هذا الشريط نهائياً
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-full border border-gold-300/60 bg-surface px-3.5 py-2 text-xs font-bold text-fg shadow-card transition-transform hover:scale-105"
        >
          <FlaskConical className="h-4 w-4 text-gold-600 dark:text-gold-300" aria-hidden />
          وضع المعاينة
        </button>
      )}
    </div>
  );
}
