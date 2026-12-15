import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  LineChart,
  Quote,
  Star,
  TrendingUp,
  Trophy,
  Users,
  Video,
  Zap,
} from 'lucide-react';
import { ButtonLink, EmptyState, ErrorState, SectionHeader, Skeleton } from '@/components/ui';
import { CourseCard } from '@/components/course/CourseCard';
import { Reveal } from '@/components/common/Reveal';
import { cn, formatNumber, formatPhone } from '@/lib/utils';
import { normalizeImageUrl } from '@/services/files';
import { contactItems, extraItems } from '@/components/layout/contact-links';
import type { Course, FaqItem, SiteSettings, Testimonial } from '@/types/models';

/* ───────────────────────────── الإحصائيات ───────────────────────────── */

export function StatsSection({ stats }: { stats: SiteSettings['stats'] }) {
  // لا تُعرض إلا الأرقام الحقيقية التي يضبطها المستر من الإعدادات — الصفر يعني "غير مضبوط"
  const items = [
    { icon: Users, value: `+${formatNumber(stats.students)}`, label: 'طالب مسجّل', show: stats.students > 0 },
    { icon: Award, value: `${stats.years}`, label: 'سنة خبرة', show: stats.years > 0 },
    { icon: TrendingUp, value: `${stats.successRate}%`, label: 'نسبة النجاح', show: stats.successRate > 0 },
    { icon: Video, value: `+${formatNumber(stats.lectures)}`, label: 'محاضرة مسجّلة', show: stats.lectures > 0 },
  ].filter((item) => item.show);
  if (items.length === 0) return null;
  return (
    <section className="relative z-10 -mt-8 sm:-mt-12" aria-label="إحصائيات المنصة">
      <div className="container-app">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {items.map((item, index) => {
            const Icon = item.icon;
            return (
              <Reveal key={item.label} delay={index * 70}>
                <div className="card flex items-center gap-3 p-4 sm:gap-4 sm:p-6">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-gold-100 to-gold-200 text-gold-700 dark:from-gold-500/20 dark:to-gold-500/10 dark:text-gold-300">
                    <Icon className="h-6 w-6" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xl font-black tabular text-fg sm:text-2xl lg:text-3xl">{item.value}</p>
                    <p className="text-xs font-semibold text-muted sm:text-sm">{item.label}</p>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────────── عن المستر ───────────────────────────── */

export function AboutSection({ settings }: { settings: SiteSettings }) {
  const heroImage = normalizeImageUrl(settings.heroImageUrl);
  return (
    <section id="about" className="scroll-mt-24 py-16 sm:py-24">
      <div className="container-app grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
        <Reveal className="lg:col-span-7">
          <SectionHeader align="start" eyebrow="تعرّف على المستر" title={settings.aboutTitle} />
          <p className="mt-5 text-sm leading-loose text-muted sm:text-base">{settings.bio}</p>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {settings.bioHighlights.map((item) => (
              <li key={item} className="flex items-start gap-2.5 rounded-xl border border-line bg-surface p-3.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-gold-600 dark:text-gold-300" aria-hidden />
                <span className="text-sm font-semibold leading-relaxed text-fg">{item}</span>
              </li>
            ))}
          </ul>
          <div className="mt-8">
            <ButtonLink to="/courses" variant="primary" icon={<ArrowLeft className="h-4 w-4" aria-hidden />}>
              استكشف الكورسات
            </ButtonLink>
          </div>
        </Reveal>

        <Reveal delay={120} className="lg:col-span-5">
          <div className="hero-bg relative overflow-hidden rounded-3xl p-7 text-fg shadow-card sm:p-9">
            <Quote className="h-12 w-12 text-gold-600 dark:text-gold-400/60" aria-hidden />
            <blockquote className="mt-4 text-lg font-bold leading-relaxed sm:text-xl">
              «هدفي إن كل طالب يفهم اللغة الإنجليزية فعلاً مش يحفظها — ومع المتابعة والامتحانات المستمرة، التفوق بيبقى مسألة وقت.»
            </blockquote>
            <div className="mt-6 flex items-center gap-3 border-t border-line pt-5">
              {heroImage ? (
                <img
                  src={heroImage}
                  alt={settings.teacherName}
                  className="h-12 w-12 rounded-full object-cover object-top ring-2 ring-gold-400/60"
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                <span
                  className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gold-500/20 text-lg font-black text-gold-700 dark:text-gold-300 ring-2 ring-gold-400/60"
                  aria-hidden
                >
                  {settings.teacherName.trim().charAt(0)}
                </span>
              )}
              <div>
                <p className="text-sm font-extrabold">{settings.teacherName}</p>
                <p className="text-xs text-gold-700 dark:text-gold-300">{settings.teacherTitle}</p>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ───────────────────────────── الكورسات ───────────────────────────── */

export function CoursesShowcase({
  courses,
  loading,
  error,
  onRetry,
}: {
  courses: Course[] | null;
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
}) {
  const list = courses ?? [];
  return (
    <section id="courses" className="scroll-mt-24 bg-surface-2/60 py-16 sm:py-24">
      <div className="container-app">
        <SectionHeader
          eyebrow="الكورسات المتاحة"
          title="اختر الكورس المناسب لصفك الدراسي"
          description="محتوى منظّم يغطي القواعد والمفردات والقراءة والكتابة خطوة بخطوة، مع امتحان بعد كل محاضرة ومتابعة مستمرة لتقدّمك."
        />
        <div className="mt-10">
          {loading && !courses ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-80 w-full rounded-2xl" />
              ))}
            </div>
          ) : error ? (
            <ErrorState message={error} onRetry={onRetry} />
          ) : list.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="h-7 w-7" aria-hidden />}
              title="لا توجد كورسات بعد"
              description="لم تُنشر أي كورسات حتى الآن. تُضاف الكورسات الجديدة باستمرار — تابعنا قريباً."
            />
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {list.slice(0, 3).map((course, index) => (
                <Reveal key={course.id} delay={index * 80}>
                  <CourseCard course={course} />
                </Reveal>
              ))}
            </div>
          )}
        </div>
        <div className="mt-10 text-center">
          <ButtonLink to="/courses" variant="outline" size="lg" icon={<ArrowLeft className="h-4 w-4" aria-hidden />}>
            عرض كل الكورسات
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────────── لماذا الشامي ───────────────────────────── */

const FEATURES = [
  { icon: Video, title: 'محاضرات مسجّلة', description: 'شاهد في أي وقت يناسبك وأعد المشاهدة بلا حدود طوال مدة اشتراكك.' },
  { icon: ClipboardCheck, title: 'امتحان بعد كل محاضرة', description: 'أسئلة اختيار من متعدد وصح/خطأ بمؤقت زمني يحاكي امتحاناتك.' },
  { icon: Zap, title: 'تصحيح تلقائي', description: 'بمجرد ما المستر يفتح لوحة التحكم، محاولتك تتصحّح تلقائياً وتعرف درجتك فوراً.' },
  { icon: LineChart, title: 'متابعة التقدّم', description: 'لوحة خاصة تعرض تقدّمك في كل كورس وآخر محاضرة توقفت عندها.' },
  { icon: Trophy, title: 'نقاط وترتيب', description: 'اكسب نقاطاً من الامتحانات والحضور وتنافس مع زملائك على مستوى الكورس.' },
];

export function FeaturesSection() {
  return (
    <section className="py-16 sm:py-24">
      <div className="container-app">
        <SectionHeader
          eyebrow="لماذا الشامي؟"
          title="كل ما تحتاجه للتفوق في مكان واحد"
          description="صمّمنا المنصة لتجمع بين الشرح، التدريب، والمتابعة — بتجربة سريعة ومريحة على الموبايل."
        />
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature, index) => {
            const Icon = feature.icon;
            return (
              <Reveal key={feature.title} delay={index * 60}>
                <div className="card card-hover h-full p-6">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-navy-900 text-gold-300 dark:bg-navy-800">
                    <Icon className="h-6 w-6" aria-hidden />
                  </span>
                  <h3 className="mt-4 text-lg font-extrabold">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{feature.description}</p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────────── آراء الطلاب ───────────────────────────── */

export function TestimonialsSection({ items }: { items: Testimonial[] }) {
  // آراء الطلاب تُعرض فقط إذا أضافها المستر من الإعدادات — لا توجد آراء افتراضية
  if (items.length === 0) return null;
  return (
    <section id="testimonials" className="scroll-mt-24 bg-surface-2/60 py-16 sm:py-24">
      <div className="container-app">
        <SectionHeader eyebrow="آراء الطلاب" title="ماذا يقول طلابنا؟" description="آراء حقيقية لطلاب حققوا تقدماً ملموساً مع المنصة." />
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item, index) => (
            <Reveal key={item.id} delay={index * 70}>
              <figure className="card flex h-full flex-col p-6">
                <div className="flex items-center gap-1" aria-label={`تقييم ${item.rating} من 5`}>
                  {Array.from({ length: 5 }).map((_, starIndex) => (
                    <Star
                      key={starIndex}
                      className={cn('h-4 w-4', starIndex < item.rating ? 'fill-gold-400 text-gold-600 dark:text-gold-400' : 'text-line')}
                      aria-hidden
                    />
                  ))}
                </div>
                <blockquote className="mt-4 flex-1 text-sm leading-relaxed text-fg">«{item.text}»</blockquote>
                <figcaption className="mt-5 border-t border-line pt-4">
                  <p className="text-sm font-extrabold">{item.name}</p>
                  <p className="text-xs text-muted">{item.grade}</p>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────────── الأسئلة الشائعة ───────────────────────────── */

export function FaqSection({ items }: { items: FaqItem[] }) {
  const [openId, setOpenId] = useState<string | null>(items[0]?.id ?? null);
  return (
    <section id="faq" className="scroll-mt-24 py-16 sm:py-24">
      <div className="container-app max-w-3xl">
        <SectionHeader eyebrow="الأسئلة الشائعة" title="إجابات على أكثر الأسئلة تكراراً" />
        <div className="mt-10 space-y-3">
          {items.map((item) => {
            const open = openId === item.id;
            return (
              <div key={item.id} className="card overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenId(open ? null : item.id)}
                  aria-expanded={open}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-start text-sm font-bold transition-colors hover:bg-surface-2 sm:text-base"
                >
                  <span>{item.question}</span>
                  <ChevronDown className={cn('h-5 w-5 shrink-0 text-muted transition-transform duration-200', open && 'rotate-180 text-accent')} aria-hidden />
                </button>
                {open && <p className="border-t border-line px-5 py-4 text-sm leading-relaxed text-muted">{item.answer}</p>}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────────── تواصل معنا ───────────────────────────── */

export function ContactSection({ settings }: { settings: SiteSettings }) {
  // نفس الخمسة اللي في الفوتر: بتظهر دايماً، وبتشتغل بس لما الإعداد يتكتب
  const channelValues: Record<string, string> = {
    phone: settings.phone ? formatPhone(settings.phone) : '',
    whatsapp: 'تواصل مباشر',
    facebook: 'صفحة المنصة',
    instagram: 'صفحة المنصة',
    tiktok: 'حساب المنصة',
    youtube: 'قناة الشرح',
    telegram: 'جروب الطلاب',
  };
  const channels = [...contactItems(settings), ...extraItems(settings)].map((item) => ({
    ...item,
    value: channelValues[item.key] ?? '',
  }));

  return (
    <section id="contact" className="scroll-mt-24 pb-20 pt-4">
      <div className="container-app">
        <div className="hero-bg overflow-hidden rounded-3xl p-7 text-fg shadow-card sm:p-12">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <h2 className="text-2xl font-black text-fg sm:text-3xl lg:text-4xl">جاهز تبدأ؟ سجّل الآن</h2>
              <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted sm:text-base">
                أنشئ حسابك في دقيقة واحدة، اختر كورسك، وابدأ المذاكرة. فريق الدعم متاح للإجابة عن أي استفسار.
              </p>
              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <ButtonLink to="/register" variant="gold" size="lg">
                  إنشاء حساب جديد
                </ButtonLink>
                <Link
                  to="/courses"
                  className="inline-flex h-12 items-center justify-center rounded-xl border border-line bg-surface-2 px-7 text-base font-semibold text-fg transition-colors hover:bg-surface-2"
                >
                  تصفّح الكورسات
                </Link>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:col-span-6">
              {channels.map((channel) => {
                const Icon = channel.icon;
                const inner = (
                  <>
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gold-500/20 text-gold-700 dark:text-gold-300">
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-fg">{channel.label}</span>
                      {channel.href ? (
                        <span className="block truncate text-xs text-muted" dir="ltr">
                          {channel.value}
                        </span>
                      ) : null}
                    </span>
                  </>
                );
                const shell =
                  'flex min-h-[64px] items-center gap-3 rounded-2xl border border-line bg-surface-2 p-4';

                if (!channel.href) {
                  return (
                    <span key={channel.key} className={shell} aria-label={`${channel.label} — لسه مش متاح`}>
                      {inner}
                    </span>
                  );
                }
                return (
                  <a
                    key={channel.key}
                    href={channel.href}
                    target={channel.external ? '_blank' : undefined}
                    rel={channel.external ? 'noopener noreferrer' : undefined}
                    aria-label={channel.label}
                    className={`${shell} transition-all hover:-translate-y-0.5 hover:border-gold-400/50 hover:bg-gold-500/10`}
                  >
                    {inner}
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
