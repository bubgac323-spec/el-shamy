import { Link } from 'react-router-dom';
import { Camera, Globe, Mail, MessageCircle, Music2, Phone, Send, Tv } from 'lucide-react';
import { Logo } from './Logo';
import { formatPhone, normalizePhone, normalizeWhatsapp } from '@/lib/utils';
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

/**
 * بيانات تواصل المستر الثابتة — تظهر في فوتر الصفحات العامة.
 * الأرقام باللاتيني كما هي (مش formatPhone) عشان تفضل واضحة وقابلة للنسخ.
 */
const TEACHER_CONTACT = {
  phone: '01224103737',
  phoneHref: 'tel:+201224103737',
  whatsapp: '01042745622',
  whatsappHref: 'https://wa.me/201042745622',
} as const;

/** حسابات المستر على السوشيال — تفتح في تاب جديد */
const TEACHER_SOCIALS = [
  { label: 'فيسبوك', href: 'https://www.facebook.com/share/1DMFvHseBH/', icon: Globe },
  { label: 'إنستجرام', href: 'https://www.instagram.com/elshamyramy', icon: Camera },
  { label: 'تيك توك', href: 'https://www.tiktok.com/@ramy.elshamy65', icon: Music2 },
] as const;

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
            ? 'font-bold text-gold-300 underline-offset-4 transition-colors hover:text-gold-200 hover:underline'
            : 'font-bold text-gold-700 underline-offset-4 transition-colors hover:underline dark:text-gold-300'
        }
      >
        Sheefo
      </a>
    </p>
  );
}

/**
 * صف تواصل قابل للضغط — ارتفاع 44px على الأقل (مساحة لمس مريحة على الموبايل).
 * الأرقام <span dir="ltr"> عشان تفضل LTR جوه نص RTL وتتعرض باللاتيني زي ما هي.
 */
function ContactRow({
  href,
  label,
  value,
  icon: Icon,
  external,
}: {
  href: string;
  label: string;
  value: string;
  icon: typeof Phone;
  external?: boolean;
}) {
  return (
    <a
      href={href}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      aria-label={`${label}: ${value}`}
      className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-2 text-sm text-navy-100/80 transition-colors hover:bg-white/5 hover:text-gold-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-400"
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/5 text-gold-400">
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <span className="shrink-0">{label}</span>
      <span dir="ltr" className="truncate font-semibold tabular-nums text-navy-100">
        {value}
      </span>
    </a>
  );
}

export function Footer({ settings, compact = false }: { settings?: SiteSettings | null; compact?: boolean }) {
  const year = new Date().getFullYear();
  const socials = [
    { href: settings?.facebook, label: 'فيسبوك', icon: Globe },
    { href: settings?.youtube, label: 'يوتيوب', icon: Tv },
    { href: settings?.telegram, label: 'تيليجرام', icon: Send },
    { href: settings?.whatsapp ? `https://wa.me/${normalizeWhatsapp(settings.whatsapp)}` : undefined, label: 'واتساب', icon: MessageCircle },
  ].filter((item) => Boolean(item.href));

  if (compact) {
    return (
      <footer className="border-t border-line bg-surface">
        <div className="container-app flex flex-col items-center justify-between gap-3 py-6 text-center sm:flex-row sm:text-start">
          <p className="text-xs text-muted">
            © {year} {PLATFORM_NAME} — جميع الحقوق محفوظة.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-semibold">
            {LEGAL_LINKS.map((link) => (
              <Link key={link.to} to={link.to} className="text-muted transition-colors hover:text-accent">
                {link.label}
              </Link>
            ))}
          </div>
          <DeveloperCredit onDark={false} />
          <div className="flex items-center gap-4">
            {socials.map((item) => {
              const Icon = item.icon;
              return (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={item.label}
                  className="text-muted transition-colors hover:text-accent"
                >
                  <Icon className="h-4 w-4" aria-hidden />
                </a>
              );
            })}
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="hero-bg pattern-grid text-white">
      <div className="container-app grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4 lg:py-16">
        <div className="sm:col-span-2">
          <Logo inverted size="lg" />
          <p className="mt-4 max-w-md text-sm leading-relaxed text-navy-100/80">
            {settings?.heroSubtitle ??
              'منصة تعليمية متكاملة لطلاب الثانوية العامة: محاضرات مسجّلة، امتحانات إلكترونية، ومتابعة مستمرة.'}
          </p>
          {socials.length > 0 && (
            <div className="mt-5 flex items-center gap-2.5">
              {socials.map((item) => {
                const Icon = item.icon;
                return (
                  <a
                    key={item.label}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={item.label}
                    className="grid h-10 w-10 place-items-center rounded-xl border border-white/15 bg-white/5 text-white transition-all hover:-translate-y-0.5 hover:border-gold-400/60 hover:bg-gold-500/20 hover:text-gold-300"
                  >
                    <Icon className="h-4 w-4" aria-hidden />
                  </a>
                );
              })}
            </div>
          )}
        </div>

        <div>
          <h3 className="text-sm font-extrabold text-gold-300">روابط سريعة</h3>
          <ul className="mt-4 space-y-2.5 text-sm">
            {QUICK_LINKS.map((link) => (
              <li key={link.to}>
                <Link to={link.to} className="text-navy-100/80 transition-colors hover:text-gold-300">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-extrabold text-gold-300">تواصل معنا</h3>
          {/* الأرقام الثابتة — ظاهرة دايماً في الصفحات العامة */}
          <ul className="mt-4 space-y-1">
            <li>
              <ContactRow href={TEACHER_CONTACT.phoneHref} label="اتصل" value={TEACHER_CONTACT.phone} icon={Phone} />
            </li>
            <li>
              <ContactRow
                href={TEACHER_CONTACT.whatsappHref}
                label="واتساب"
                value={TEACHER_CONTACT.whatsapp}
                icon={MessageCircle}
                external
              />
            </li>
          </ul>

          {/* حسابات السوشيال — مساحة لمس 44px */}
          <ul className="mt-3 flex flex-wrap items-center gap-2">
            {TEACHER_SOCIALS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.label}>
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={item.label}
                    className="flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-navy-100 transition-all hover:-translate-y-0.5 hover:border-gold-400/60 hover:bg-gold-500/20 hover:text-gold-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-400"
                  >
                    <Icon className="h-4 w-4 text-gold-400" aria-hidden />
                    {item.label}
                  </a>
                </li>
              );
            })}
          </ul>

          {/* القائمة القديمة زي ما هي — بتظهر بس لو الإعدادات فيها أرقام مختلفة عن الثابتة */}
          <ul className="mt-4 space-y-3 text-sm text-navy-100/80">
            {settings?.phone && normalizePhone(settings.phone) !== normalizePhone(TEACHER_CONTACT.phone) && (
              <li>
                <a href={`tel:${settings.phone}`} className="inline-flex items-center gap-2 transition-colors hover:text-gold-300">
                  <Phone className="h-4 w-4 text-gold-400" aria-hidden />
                  <span dir="ltr">{formatPhone(settings.phone)}</span>
                </a>
              </li>
            )}
            {settings?.whatsapp && normalizeWhatsapp(settings.whatsapp) !== '201042745622' && (
              <li>
                <a
                  href={`https://wa.me/${normalizeWhatsapp(settings.whatsapp)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 transition-colors hover:text-gold-300"
                >
                  <MessageCircle className="h-4 w-4 text-gold-400" aria-hidden />
                  <span>واتساب</span>
                </a>
              </li>
            )}
            <li className="inline-flex items-center gap-2">
              <Mail className="h-4 w-4 text-gold-400" aria-hidden />
              <span>الدعم الفني من داخل المنصة</span>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-app flex flex-col items-center justify-between gap-2 py-5 text-center text-xs text-navy-100/60 sm:flex-row">
          <p>
            © {year} {PLATFORM_NAME} — جميع الحقوق محفوظة.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-semibold">
            {LEGAL_LINKS.map((link) => (
              <Link key={link.to} to={link.to} className="text-navy-100/70 transition-colors hover:text-gold-300">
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
