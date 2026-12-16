import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import {
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Sparkles,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { getDashboardStats } from '@/services/admin';
import { isDemoMode } from '@/lib/backend';
import { useAsync } from '@/hooks/useAsync';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { useStatsRefresh } from '@/lib/events';
import { Suspense } from 'react';
import { Avatar, Button, PageLoader } from '@/components/ui';
import { Logo } from './Logo';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { cn } from '@/lib/utils';
import { getErrorMessage } from '@/lib/errors';

/** شريط الإعلان العلوي (من إعدادات المنصة) */
function AnnouncementBar({ text, plain = false }: { text: string; plain?: boolean }) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;
  // في الصفحة الرئيسية الشريط بتدرّج لونه مميز، وفي باقي الصفحات بنفس سطح الهيدر
  const surface = plain
    ? 'border-b border-line bg-surface text-fg'
    : 'bg-gradient-to-l from-gold-100 via-surface-2 to-gold-100 text-fg dark:from-navy-900 dark:via-navy-800 dark:to-navy-900 dark:text-fg';
  return (
    <div className={`${surface} px-4 py-2`}>
      <div className="container-app flex items-center justify-between gap-3">
        <p className="flex flex-1 items-center justify-center gap-2 text-center text-xs font-semibold sm:text-sm">
          <Sparkles className="h-4 w-4 shrink-0 text-gold-700 dark:text-gold-300" aria-hidden />
          <span>{text}</span>
        </p>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="rounded-lg p-1 text-muted transition-colors hover:text-fg"
          aria-label="إخفاء الإعلان"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}

export function PublicLayout() {
  const { data: settings } = useSiteSettings();
  const location = useLocation();
  return (
    <div className="flex min-h-screen flex-col">
      {settings?.announcement && <AnnouncementBar text={settings.announcement} plain={location.pathname !== '/'} />}
      <Navbar />
      <main className="flex-1">
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer settings={settings} />
    </div>
  );
}

export function StudentLayout() {
  const { data: settings } = useSiteSettings();
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer settings={settings} compact />
    </div>
  );
}

type AdminLink = {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  /** شارة طلبات الدفع المعلّقة */
  badge?: boolean;
  /** شارة المحاولات في انتظار التصحيح */
  gradingBadge?: boolean;
};

const ADMIN_LINKS: AdminLink[] = [
  { to: '/admin', label: 'نظرة عامة', icon: LayoutDashboard, end: true },
  { to: '/admin/courses', label: 'الكورسات', icon: BookOpen },
  { to: '/admin/exams', label: 'الامتحانات', icon: ClipboardList, gradingBadge: true },
  { to: '/admin/payments', label: 'طلبات الدفع', icon: CreditCard, badge: true },
  { to: '/admin/codes', label: 'أكواد التفعيل', icon: Ticket },
  { to: '/admin/students', label: 'الطلاب', icon: Users },
  { to: '/admin/settings', label: 'الإعدادات', icon: Settings },
];

export function AdminLayout() {
  const { profile, signOut } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [gradingPending, setGradingPending] = useState(false);

  const loadStats = useCallback(() => getDashboardStats(), []);
  const { data: stats, reload } = useAsync(loadStats, []);
  useStatsRefresh(reload);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // فتح أي صفحة من لوحة المستر = تصحيح كل المحاولات المعلّقة تلقائياً.
  // (لا يوجد Cloud Functions في خطة Spark؛ التصحيح لا يحدث إلا ما دام متصفح المستر مفتوحاً.)
  useEffect(() => {
    // خدمة التصحيح للوحة المستر بس — بنحمّلها هنا مش مع أول تحميل للتطبيق
    void import('@/services/grading')
      .then(({ gradePendingAttempts }) => gradePendingAttempts())
      .catch((error: unknown) => {
        console.warn('[admin] تعذّر تصحيح المحاولات المعلّقة عند فتح اللوحة.', error);
      });
  }, []);

  const handleGradePending = async () => {
    setGradingPending(true);
    try {
      const { gradePendingAttempts } = await import('@/services/grading');
      const graded = await gradePendingAttempts();
      if (graded.length === 0) toast.info('لا توجد محاولات معلّقة — كل المحاولات مصحّحة.');
      else toast.success(`تم تصحيح ${graded.length} محاولة.`);
      reload();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر تصحيح المحاولات المعلّقة.'));
    } finally {
      setGradingPending(false);
    }
  };

  // إشعار المستر بكل تصحيح أو إضافة نقاط تحدث من جهازه
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let active = true;
    void import('@/services/grading').then(({ onGraded }) => {
      if (!active) return;
      unsubscribe = onGraded((event) => {
        if (event.kind === 'exam') {
          toast.success(`تم تصحيح «${event.examTitle}» — ${event.scorePercent}%`);
        } else {
          toast.info(`تم إضافة نقاط حضور «${event.sessionTitle}».`);
        }
        // بعد أي تصحيح: حدِّث العدادات حتى تختفي شارة «في انتظار التصحيح» فوراً
        reload();
      });
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [toast, reload]);

  const handleSignOut = async () => {
    try {
      await signOut();
      toast.success('تم تسجيل الخروج.');
      navigate('/');
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر تسجيل الخروج.'));
    }
  };

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-line px-5 sm:h-20">
        <Logo inverted />
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-xl p-2 text-muted hover:bg-surface-2 hover:text-fg lg:hidden"
          aria-label="إغلاق القائمة"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="قائمة لوحة التحكم">
        {ADMIN_LINKS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold transition-all',
                  isActive
                    ? 'bg-gradient-to-l from-gold-500 to-gold-400 text-navy-950 shadow-gold'
                    : 'text-muted hover:bg-surface-2 hover:text-fg',
                )
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="h-5 w-5 shrink-0" aria-hidden />
                {item.label}
              </span>
              {item.badge && stats && stats.pendingPayments > 0 && (
                <span className="grid h-6 min-w-6 place-items-center rounded-full bg-red-500 px-1.5 text-xs font-bold text-fg">
                  {stats.pendingPayments}
                </span>
              )}
              {item.gradingBadge && stats && stats.pendingGrading > 0 && (
                <span
                  className="grid h-6 min-w-6 place-items-center rounded-full bg-gold-500 px-1.5 text-xs font-bold text-navy-950"
                  title={`${stats.pendingGrading} محاولة في انتظار التصحيح`}
                >
                  {stats.pendingGrading}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-line p-4">
        <p className="mb-3 rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-[11px] leading-relaxed text-muted">
          <span className="me-1.5 inline-block h-2 w-2 rounded-full bg-emerald-400 align-middle" aria-hidden />
          {isDemoMode
            ? 'وضع المعاينة: التصحيح التلقائي مُحاكى ويعمل دائماً.'
            : 'التصحيح التلقائي يعمل من هذه الصفحة — اتركها مفتوحة.'}
        </p>
        {profile && (
          <div className="mb-3 flex items-center gap-3">
            <Avatar name={profile.name} size="md" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-fg">{profile.name}</p>
              <p className="truncate text-xs text-muted">مشرف المنصة</p>
            </div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Link
            to="/"
            className="rounded-xl border border-line px-3 py-2 text-center text-xs font-semibold text-fg transition-colors hover:bg-surface-2"
          >
            عرض المنصة
          </Link>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-400/30 px-3 py-2 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/15"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden />
            خروج
          </button>
        </div>
        <button
          type="button"
          onClick={() => void handleGradePending()}
          disabled={gradingPending}
          className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-gold-400/40 bg-gold-500/10 px-3 py-2.5 text-xs font-bold text-gold-800 dark:text-gold-200 transition-colors hover:bg-gold-500/20 disabled:opacity-60"
        >
          <ClipboardCheck className="h-3.5 w-3.5" aria-hidden />
          {gradingPending ? 'جاري التصحيح…' : 'صحّح المعلّق'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-bg">
      <aside className="hidden w-72 shrink-0 hero-bg lg:block">
        <div className="sticky top-0 h-screen">{sidebar}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-sm animate-fade-in" onClick={() => setMobileOpen(false)} aria-hidden />
          <div className="relative z-10 h-full w-72 max-w-[85vw] hero-bg">{sidebar}</div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line glass px-4 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="grid h-10 w-10 place-items-center rounded-xl text-fg hover:bg-surface-2"
            aria-label="فتح قائمة لوحة التحكم"
          >
            <Menu className="h-5 w-5" aria-hidden />
          </button>
          <span className="text-sm font-extrabold">لوحة التحكم</span>
          <Button variant="ghost" size="sm" onClick={() => navigate('/')}>
            المنصة
          </Button>
        </header>
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}

export function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const element = document.getElementById(hash.slice(1));
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname, hash]);
  return null;
}
