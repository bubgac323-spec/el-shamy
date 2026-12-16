import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, LayoutDashboard, LogOut, Menu, Moon, ShieldCheck, Sun, User, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import { useClickOutside } from '@/hooks/useClickOutside';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { Avatar, ButtonLink, Skeleton } from '@/components/ui';
import { Logo } from './Logo';
import { NotificationsMenu } from './NotificationsMenu';
import { cn } from '@/lib/utils';
import { getErrorMessage } from '@/lib/errors';

const NAV_LINKS = [
  { to: '/', label: 'الرئيسية', end: true },
  { to: '/courses', label: 'الكورسات' },
  { to: '/#about', label: 'عن المستر' },
  { to: '/#testimonials', label: 'آراء الطلاب' },
  { to: '/#faq', label: 'الأسئلة الشائعة' },
  { to: '/#contact', label: 'تواصل معنا' },
];

function UserMenu() {
  const { profile, isAdmin, signOut } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useClickOutside<HTMLDivElement>(() => setOpen(false), open);

  if (!profile) return null;

  const handleSignOut = async () => {
    setOpen(false);
    try {
      await signOut();
      toast.success('تم تسجيل الخروج بنجاح.');
      navigate('/');
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر تسجيل الخروج.'));
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-2 rounded-xl p-1 transition-colors hover:bg-surface-2"
        aria-expanded={open}
        aria-label="قائمة الحساب"
      >
        <Avatar name={profile.name} size="sm" />
        <span className="hidden max-w-[120px] truncate text-sm font-bold text-fg sm:inline">{profile.name.split(' ')[0]}</span>
        <ChevronDown className="hidden h-4 w-4 text-muted sm:block" aria-hidden />
      </button>

      {open && (
        <div className="absolute end-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-line bg-surface shadow-card animate-slide-down">
          <div className="border-b border-line px-4 py-3">
            <p className="truncate text-sm font-bold text-fg">{profile.name}</p>
            <p className="truncate text-xs text-muted">{profile.email}</p>
          </div>
          <div className="p-1.5">
            {isAdmin ? (
              <Link
                to="/admin"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-fg transition-colors hover:bg-surface-2"
              >
                <ShieldCheck className="h-4 w-4 text-gold-600 dark:text-gold-300" aria-hidden />
                لوحة التحكم
              </Link>
            ) : (
              <Link
                to="/dashboard"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-fg transition-colors hover:bg-surface-2"
              >
                <LayoutDashboard className="h-4 w-4 text-gold-600 dark:text-gold-300" aria-hidden />
                لوحة الطالب
              </Link>
            )}
            <Link
              to="/dashboard/profile"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-fg transition-colors hover:bg-surface-2"
            >
              <User className="h-4 w-4 text-muted" aria-hidden />
              الملف الشخصي
            </Link>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
            >
              <LogOut className="h-4 w-4" aria-hidden />
              تسجيل الخروج
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function Navbar() {
  const { user, profile, loading, isAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { data: settings } = useSiteSettings();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  // رابط "آراء الطلاب" يظهر فقط إذا كانت هناك آراء مضبوطة من الإعدادات
  const navLinks = useMemo(() => {
    const base = NAV_LINKS.filter((link) => link.to !== '/#testimonials' || (settings?.testimonials.length ?? 0) > 0);
    // «كورساتي» للطالب المسجّل فقط — أقصر طريق لكورساته
    if (profile?.role === 'student') return [{ to: '/courses?tab=mine', label: 'كورساتي' }, ...base];
    return base;
  }, [settings?.testimonials.length, profile?.role]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.hash]);

  const dashboardLink = isAdmin ? '/admin' : '/dashboard';
  const dashboardLabel = isAdmin ? 'لوحة التحكم' : 'لوحة الطالب';

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 glass">
      <nav className="container-app flex h-16 items-center justify-between gap-3 sm:h-20" aria-label="التنقل الرئيسي">
        <Logo />

        <div className="hidden items-center gap-1 lg:flex">
          {navLinks.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                cn(
                  'rounded-xl px-3 py-2 text-sm font-semibold transition-colors',
                  isActive && link.to !== '/' ? 'bg-surface-2 text-fg' : 'text-muted hover:bg-surface-2 hover:text-fg',
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
        </div>

        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="grid h-10 w-10 place-items-center rounded-xl text-fg transition-colors hover:bg-surface-2"
            aria-label={theme === 'dark' ? 'التبديل للوضع الفاتح' : 'التبديل للوضع الداكن'}
          >
            {theme === 'dark' ? <Sun className="h-5 w-5 text-gold-300" aria-hidden /> : <Moon className="h-5 w-5" aria-hidden />}
          </button>

          {loading ? (
            <Skeleton className="h-9 w-24" />
          ) : user && profile ? (
            <>
              <NotificationsMenu />
              <UserMenu />
            </>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <ButtonLink to="/login" variant="ghost" size="sm">
                تسجيل الدخول
              </ButtonLink>
              <ButtonLink to="/register" variant="gold" size="sm">
                حساب جديد
              </ButtonLink>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((value) => !value)}
            className="grid h-10 w-10 place-items-center rounded-xl text-fg transition-colors hover:bg-surface-2 lg:hidden"
            aria-label={mobileOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
          </button>
        </div>
      </nav>

      {/* الدرج بره الهيدر عبر portal: الهيدر عنده backdrop-blur، وأي عنصر جواه position:fixed بيتحسب بالنسبة للهيدر مش للشاشة */}
      {mobileOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="قائمة التنقل">
          <div
            className="absolute inset-0 animate-fade-in bg-navy-950/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-hidden
          />
          <div className="absolute inset-y-0 left-0 flex w-[82%] max-w-[320px] animate-slide-in-left flex-col overflow-y-auto bg-surface p-4 shadow-card">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-bold text-fg">القائمة</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="grid h-9 w-9 place-items-center rounded-xl text-fg transition-colors hover:bg-surface-2"
                aria-label="إغلاق القائمة"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <div className="flex flex-col gap-1">
              {navLinks.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl px-3 py-2.5 text-sm font-semibold text-fg transition-colors hover:bg-surface-2"
                >
                  {link.label}
                </Link>
              ))}
            </div>
            <div className="mt-4 flex flex-col gap-2">
            {user && profile ? (
              <>
                <ButtonLink to={dashboardLink} variant="gold" fullWidth>
                  {dashboardLabel}
                </ButtonLink>
                <ButtonLink to="/dashboard/profile" variant="outline" fullWidth>
                  الملف الشخصي
                </ButtonLink>
              </>
            ) : (
              <>
                <ButtonLink to="/login" variant="outline" fullWidth>
                  تسجيل الدخول
                </ButtonLink>
                <ButtonLink to="/register" variant="gold" fullWidth>
                  إنشاء حساب جديد
                </ButtonLink>
              </>
            )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </header>
  );
}
