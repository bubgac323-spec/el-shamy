import { Link } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { Logo } from './Logo';
import { contactItems, extraItems, type ContactItem } from './contact-links';
import { PLATFORM_NAME } from '@/lib/constants';
import type { SiteSettings } from '@/types/models';

const QUICK_LINKS = [
  { to: '/', label: 'الرئيسية' },
  { to: '/courses', label: 'الكورسات' },
  { to: '/login', label: 'تسجيل الدخول' },
  { to: '/register', label: 'إنشاء حساب' },
];

/** روابط قانونية — تظهر في الفوتر الكامل والمختصر */
const LEGAL_LINKS = [
  { to: '/privacy', label: 'سياسة الخصوصية' },
  { to: '/terms', label: 'شروط الاستخدام' },
];

const DEVELOPER_WHATSAPP = 'https://wa.me/201012019938';

/** سطر حقوق التطوير — يظهر في الفوتر الكامل والمختصر */
function DeveloperCredit({ onDark }: { onDark: boolean }) {
  return (
    <p>
      تم التطوير بواسطة{' '}
      <a
        href={DEVELOPER_WHATSAPP}
        target="_blank"
        rel="noopener noreferrer"
        className={
          onDark
            ? 'inline-flex min-h-[44px] items-center font-bold text-gold-300 underline-offset-4 transition-colors hover:text-gold-200 hover:underline'
            : 'inline-flex min-h-[44px] items-center font-bold text-gold-700 underline-offset-4 transition-colors hover:underline dark:text-gold-300'
        }
      >
        Sheefo
      </a>
    </p>
  );
}

/**
 * أيقونة تواصل واحدة: لو الإعداد مليان بقت لينك شغّال،
 * ولو فاضي تفضل ظاهرة بنفس الشكل لكن مش بتعمل أي حاجة عند الضغط.
 */
function ContactIcon({ item }: { item: ContactItem }) {
  const Icon = item.icon;
  const base =
    'grid h-12 w-12 place-items-center rounded-xl border border-line bg-surface-2 text-gold-700 transition-all hover:border-gold-500/60 hover:bg-gold-500/10 dark:text-gold-300';

  if (!item.href) {
    return (
      <span className={base} aria-label={`${item.label} — لسه مش متاح`} title={item.label}>
        <Icon className="h-[22px] w-[22px]" />
      </span>
    );
  }

  return (
    <a
      href={item.href}
      {...(item.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      aria-label={item.label}
      title={item.label}
      className={base}
    >
      <Icon className="h-[22px] w-[22px]" />
    </a>
  );
}

export function Footer({ settings, compact = false }: { settings?: SiteSettings | null; compact?: boolean }) {
  const year = new Date().getFullYear();
  const contacts = contactItems(settings);
  const extras = extraItems(settings);

  if (compact) {
    return (
      <footer className="border-t border-line bg-surface">
        <div className="container-app flex flex-col items-center justify-between gap-3 py-6 text-center sm:flex-row sm:text-start">
          <p className="text-xs text-muted">
            © {year} {PLATFORM_NAME} — جميع الحقوق محفوظة.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 text-[13px] font-semibold">
            {LEGAL_LINKS.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="inline-flex min-h-[44px] items-center px-1 text-muted transition-colors hover:text-accent"
              >
                {link.label}
              </Link>
            ))}
          </div>
          <DeveloperCredit onDark={false} />
          <div className="flex items-center gap-2">
            {[...contacts, ...extras].map((item) => (
              <ContactIcon key={item.key} item={item} />
            ))}
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="hero-bg text-fg">
      <div className="container-app grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4 lg:py-16">
        <div className="sm:col-span-2">
          <Logo inverted size="lg" />
          <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
            {settings?.heroSubtitle ??
              'منصة تعليمية متكاملة: محاضرات مسجّلة، امتحانات إلكترونية، ومتابعة مستمرة.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            {[...contacts, ...extras].map((item) => (
              <ContactIcon key={item.key} item={item} />
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-sm font-extrabold text-gold-700 dark:text-gold-300">روابط سريعة</h3>
          <ul className="mt-4 space-y-2.5 text-sm">
            {QUICK_LINKS.map((link) => (
              <li key={link.to}>
                <Link
                  to={link.to}
                  className="inline-flex min-h-[44px] items-center text-muted transition-colors hover:text-gold-700 dark:hover:text-gold-300"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-extrabold text-gold-700 dark:text-gold-300">تواصل معنا</h3>
          <ul className="mt-4 space-y-2.5 text-sm">
            {contacts.map((item) => (
              <li key={item.key}>
                {item.href ? (
                  <a
                    href={item.href}
                    {...(item.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-2 text-muted transition-colors hover:bg-surface-2 hover:text-gold-700 dark:hover:text-gold-300"
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-gold-700 dark:text-gold-300">
                      <item.icon className="h-4 w-4" aria-hidden />
                    </span>
                    <span>{item.label}</span>
                  </a>
                ) : (
                  <span
                    className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-2 text-muted"
                    aria-label={`${item.label} — لسه مش متاح`}
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-gold-700 dark:text-gold-300">
                      <item.icon className="h-4 w-4" aria-hidden />
                    </span>
                    <span>{item.label}</span>
                  </span>
                )}
              </li>
            ))}
            <li className="flex min-h-[44px] items-center gap-2.5 px-2 text-muted">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-gold-700 dark:text-gold-300">
                <Mail className="h-4 w-4" aria-hidden />
              </span>
              <span>الدعم الفني من داخل المنصة</span>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="container-app flex flex-col items-center justify-between gap-2 py-5 text-center text-[13px] text-muted sm:flex-row">
          <p>
            © {year} {PLATFORM_NAME} — جميع الحقوق محفوظة.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-semibold">
            {LEGAL_LINKS.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="inline-flex min-h-[44px] items-center px-1 text-muted transition-colors hover:text-gold-700 dark:hover:text-gold-300"
              >
                {link.label}
              </Link>
            ))}
          </div>
          <DeveloperCredit onDark />
        </div>
      </div>
    </footer>
  );
}
