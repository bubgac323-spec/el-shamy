import { ArrowLeft, CheckCircle2, PlayCircle, Sparkles } from 'lucide-react';
import { ButtonLink } from '@/components/ui';
import { formatNumber } from '@/lib/utils';
import { normalizeImageUrl } from '@/services/files';
import type { SiteSettings } from '@/types/models';

export function Hero({ settings }: { settings: SiteSettings }) {
  // صورة المستر اختيارية: بدون رابط تظهر بطاقة بالاسم والمسمّى فقط (لا صورة مكسورة)
  const heroImage = normalizeImageUrl(settings.heroImageUrl);
  return (
    <section className="hero-bg relative overflow-hidden text-fg">
      <div className="container-app relative grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-12 lg:gap-10 lg:py-24">
        <div className="animate-fade-up lg:col-span-7">
          <span className="inline-flex items-center gap-2 rounded-full border border-gold-400/40 bg-gold-500/10 px-3.5 py-1.5 text-xs font-bold text-gold-700 dark:text-gold-300 sm:text-sm">
            <Sparkles className="h-4 w-4" aria-hidden />
            {settings.heroBadge}
          </span>
          <h1 className="mt-5 text-3xl font-black leading-[1.3] text-fg sm:text-5xl lg:text-[3.25rem]">
            {settings.heroTitle}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">{settings.heroSubtitle}</p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <ButtonLink to="/register" variant="gold" size="lg" icon={<ArrowLeft className="h-5 w-5" aria-hidden />}>
              ابدأ رحلتك الآن
            </ButtonLink>
            <ButtonLink
              to="/courses"
              variant="outline"
              size="lg"
              className="border-line bg-surface-2 text-fg hover:border-gold-400/60 hover:bg-surface-2"
              icon={<PlayCircle className="h-5 w-5" aria-hidden />}
            >
              تصفّح الكورسات
            </ButtonLink>
          </div>

          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2.5 text-sm font-medium text-muted">
            {['شرح القواعد والمفردات خطوة بخطوة', 'امتحانات إلكترونية تتصحّح تلقائياً في ثواني', 'متابعة مستمرة لتقدّمك'].map((item) => (
              <li key={item} className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-gold-600 dark:text-gold-400" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="animate-fade-up lg:col-span-5" style={{ animationDelay: '120ms' }}>
          <div className="relative mx-auto max-w-[360px]">
            <div
              className="absolute -inset-4 rounded-[2.5rem] bg-gradient-to-tr from-gold-500/30 via-transparent to-navy-400/20 blur-2xl"
              aria-hidden
            />
            <div className="relative overflow-hidden rounded-[2rem] border-2 border-gold-400/50 bg-navy-900 shadow-2xl">
              {heroImage ? (
                <>
                  <img
                    src={heroImage}
                    alt={settings.teacherName}
                    className="aspect-[4/5] w-full object-cover object-top"
                    fetchPriority="high"
                    decoding="async"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-5">
                    <p className="text-lg font-extrabold text-fg">{settings.teacherName}</p>
                    <p className="text-xs font-medium text-gold-700 dark:text-gold-300">{settings.teacherTitle}</p>
                  </div>
                </>
              ) : (
                <div className="hero-bg grid aspect-[4/5] w-full place-items-center p-8 text-center">
                  <div>
                    <p className="text-3xl font-black leading-snug text-fg sm:text-4xl">{settings.teacherName}</p>
                    <p className="mt-3 text-sm font-medium text-gold-700 dark:text-gold-300">{settings.teacherTitle}</p>
                  </div>
                </div>
              )}
            </div>

            {/* الشارتان تظهران فقط عند ضبط أرقام حقيقية من الإعدادات، وفي أعلى الصورة حتى لا تغطيا اسم المستر */}
            {settings.stats.students > 0 && (
              <div className="absolute -top-4 -end-3 rounded-2xl border border-white/10 bg-navy-900/95 px-4 py-3 text-white shadow-card">
                <p className="text-xl font-black tabular text-gold-700 dark:text-gold-300">+{formatNumber(settings.stats.students)}</p>
                <p className="text-[11px] text-muted">طالب مسجّل</p>
              </div>
            )}
            {settings.stats.successRate > 0 && (
              <div className="absolute -top-4 -start-3 rounded-2xl bg-white px-4 py-3 text-navy-900 shadow-card">
                <p className="text-xl font-black tabular">{settings.stats.successRate}%</p>
                <p className="text-[11px] font-semibold text-navy-600">نسبة النجاح</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
