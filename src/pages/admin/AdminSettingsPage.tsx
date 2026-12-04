import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { HelpCircle, MessageSquareQuote, Plus, Save, Settings, Trash2 } from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { getPaymentSettings, getSiteSettings, updatePaymentSettings, updateSiteSettings } from '@/services/settings';
import { settingsSchema, type SettingsValues, arrayFieldError } from '@/lib/validation';
import { useAsync } from '@/hooks/useAsync';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { Button, Card, Field, Input, LoadingBlock, Textarea } from '@/components/ui';
import { ImageField, StringListField } from '@/components/admin/AdminFields';
import { AdminsCard } from '@/components/admin/AdminsCard';
import { generateId } from '@/lib/utils';
import { getErrorMessage } from '@/lib/errors';
import type { FaqItem, Testimonial } from '@/types/models';

export default function AdminSettingsPage() {
  const toast = useToast();
  const { data, loading, reload } = useAsync(async () => {
    const [site, payment] = await Promise.all([getSiteSettings(), getPaymentSettings()]);
    return { site, payment };
  }, []);
  const settings = data?.site;
  const paymentSettings = data?.payment;
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [extraError, setExtraError] = useState<string | null>(null);

  useDocumentMeta({ title: 'إعدادات المنصة', description: 'تعديل بيانات المنصة وأرقام الدفع.', noIndex: true });

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<SettingsValues>({ resolver: zodResolver(settingsSchema) });

  useEffect(() => {
    if (!settings || !paymentSettings) return;
    reset({
      platformName: settings.platformName,
      teacherName: settings.teacherName,
      teacherTitle: settings.teacherTitle,
      subject: settings.subject,
      heroBadge: settings.heroBadge,
      heroTitle: settings.heroTitle,
      heroSubtitle: settings.heroSubtitle,
      heroImageUrl: settings.heroImageUrl,
      aboutTitle: settings.aboutTitle,
      bio: settings.bio,
      phone: settings.phone,
      whatsapp: settings.whatsapp,
      facebook: settings.facebook,
      youtube: settings.youtube,
      telegram: settings.telegram,
      vodafoneCashNumber: paymentSettings.vodafoneCashNumber,
      instapayAddress: paymentSettings.instapayAddress,
      paymentNotes: paymentSettings.paymentNotes,
      announcement: settings.announcement,
      students: settings.stats.students,
      years: settings.stats.years,
      successRate: settings.stats.successRate,
      lectures: settings.stats.lectures,
      bioHighlights: settings.bioHighlights,
    });
    setTestimonials(settings.testimonials);
    setFaqs(settings.faqs);
  }, [settings, paymentSettings, reset]);

  const heroImageUrl = watch('heroImageUrl') ?? '';
  const bioHighlights = watch('bioHighlights') ?? [];

  const onSubmit = async (values: SettingsValues) => {
    setExtraError(null);
    if (testimonials.some((item) => !item.name.trim() || !item.text.trim())) {
      setExtraError('أكمل اسم ونص كل شهادة أو احذفها.');
      return;
    }
    if (faqs.some((item) => !item.question.trim() || !item.answer.trim())) {
      setExtraError('أكمل السؤال والإجابة لكل عنصر في الأسئلة الشائعة أو احذفه.');
      return;
    }
    const { students, years, successRate, lectures, vodafoneCashNumber, instapayAddress, paymentNotes, ...rest } = values;
    try {
      await Promise.all([
        updateSiteSettings({
          ...rest,
          stats: { students, years, successRate, lectures },
          testimonials,
          faqs,
        }),
        updatePaymentSettings({ vodafoneCashNumber, instapayAddress, paymentNotes }),
      ]);
      toast.success('تم حفظ الإعدادات.');
      reload();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر حفظ الإعدادات.'));
    }
  };

  if (loading && !settings) return <LoadingBlock rows={5} />;

  return (
    <div className="space-y-6">
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">الإعدادات</h1>
          <p className="mt-1 text-sm text-muted">بيانات المنصة، أرقام الدفع، صفحة الهبوط، والتواصل. الحقول الاختيارية الفارغة لا تظهر للزوار.</p>
        </div>
        <Button type="submit" variant="gold" loading={isSubmitting} icon={<Save className="h-4 w-4" aria-hidden />}>
          حفظ كل الإعدادات
        </Button>
      </div>

      {extraError && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200" role="alert">
          {extraError}
        </p>
      )}

      {/* الهوية */}
      <Card className="p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-extrabold">
          <Settings className="h-5 w-5 text-gold-600 dark:text-gold-300" aria-hidden />
          الهوية
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="اسم المنصة" error={errors.platformName?.message} required htmlFor="s-platform">
            <Input id="s-platform" {...register('platformName')} />
          </Field>
          <Field label="اسم المستر" error={errors.teacherName?.message} required htmlFor="s-teacher">
            <Input id="s-teacher" {...register('teacherName')} />
          </Field>
          <Field label="المسمّى الوظيفي" error={errors.teacherTitle?.message} required htmlFor="s-title">
            <Input id="s-title" {...register('teacherTitle')} />
          </Field>
          <Field
            label="المادة"
            error={errors.subject?.message}
            required
            htmlFor="s-subject"
            hint="تظهر في عنوان تبويب المتصفح: «الشامي — مستر رامي الشامي | اللغة الإنجليزية». لو مكتوبة «الفيزياء» هتظهر زي ما هي."
          >
            <Input id="s-subject" {...register('subject')} />
          </Field>
        </div>
        <p className="mt-4 rounded-xl border border-amber-300/60 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
          بنلاحظ تكرار ظهور كلمة «فيزياء» في عنوان الموقع ووصفه. راجع الحقول دي واكتب المادة والمسمّى الصحيحين:
          <span className="font-bold"> المسمّى الوظيفي</span>، <span className="font-bold">المادة</span>،
          <span className="font-bold"> الشارة أعلى العنوان</span>، <span className="font-bold">العنوان الرئيسي</span>،
          و<span className="font-bold"> السيرة</span> — أي حقل مكتوب فيه «فيزياء» هيظهر بها للطلاب وفي تبويب المتصفح وعلى واتساب.
        </p>
      </Card>

      {/* الهيرو */}
      <Card className="p-5 sm:p-6">
        <h2 className="text-lg font-extrabold">الصفحة الرئيسية</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="الشارة أعلى العنوان" error={errors.heroBadge?.message} required htmlFor="s-badge">
            <Input id="s-badge" {...register('heroBadge')} />
          </Field>
          <Field label="العنوان الرئيسي" error={errors.heroTitle?.message} required htmlFor="s-hero-title">
            <Input id="s-hero-title" {...register('heroTitle')} />
          </Field>
          <Field label="الوصف المختصر" error={errors.heroSubtitle?.message} required htmlFor="s-hero-sub" className="sm:col-span-2">
            <Textarea id="s-hero-sub" rows={2} {...register('heroSubtitle')} />
          </Field>
          <Field label="عنوان النبذة" error={errors.aboutTitle?.message} required htmlFor="s-about">
            <Input id="s-about" {...register('aboutTitle')} />
          </Field>
          <Field label="إعلان أعلى الصفحة (اختياري)" error={errors.announcement?.message} htmlFor="s-announcement">
            <Input id="s-announcement" placeholder="اتركه فارغاً لإخفاء الشريط" {...register('announcement')} />
          </Field>
          <Field label="نبذة عن المستر" error={errors.bio?.message} required htmlFor="s-bio" className="sm:col-span-2">
            <Textarea id="s-bio" rows={4} {...register('bio')} />
          </Field>
        </div>

        <div className="mt-4">
          <ImageField
            label="صورة المستر"
            value={heroImageUrl}
            onChange={(url) => setValue('heroImageUrl', url, { shouldValidate: true, shouldDirty: true })}
            error={errors.heroImageUrl?.message}
            hint="اختياري — صورة شخصية طولية. اتركها فارغة لتظهر بطاقة بالاسم فقط"
            aspect="aspect-[4/5]"
          />
        </div>

        <div className="mt-4">
          <StringListField
            label="نقاط النبذة"
            values={bioHighlights}
            onChange={(next) => setValue('bioHighlights', next, { shouldValidate: true, shouldDirty: true })}
            error={arrayFieldError(errors.bioHighlights)}
            placeholder="مثال: امتحان إلكتروني بعد كل محاضرة"
          />
        </div>

        <div className="mt-5">
          <p className="text-sm font-semibold text-fg">إحصائيات الصفحة الرئيسية (اختياري)</p>
          <p className="mt-1 text-xs text-muted">
            اكتب أرقاماً حقيقية فقط — أي رقم يساوي 0 لن يظهر في الصفحة الرئيسية.
          </p>
          <div className="mt-3 grid gap-4 sm:grid-cols-4">
            <Field label="عدد الطلاب" error={errors.students?.message} htmlFor="s-students">
              <Input id="s-students" type="number" min={0} dir="ltr" className="text-start" {...register('students')} />
            </Field>
            <Field label="سنوات الخبرة" error={errors.years?.message} htmlFor="s-years">
              <Input id="s-years" type="number" min={0} dir="ltr" className="text-start" {...register('years')} />
            </Field>
            <Field label="نسبة النجاح %" error={errors.successRate?.message} htmlFor="s-success">
              <Input id="s-success" type="number" min={0} max={100} dir="ltr" className="text-start" {...register('successRate')} />
            </Field>
            <Field label="عدد المحاضرات" error={errors.lectures?.message} htmlFor="s-lectures">
              <Input id="s-lectures" type="number" min={0} dir="ltr" className="text-start" {...register('lectures')} />
            </Field>
          </div>
        </div>
      </Card>

      {/* الدفع */}
      <Card className="p-5 sm:p-6">
        <h2 className="text-lg font-extrabold">بيانات الدفع</h2>
        <p className="mt-1 text-xs text-muted">
          تظهر للطلاب المسجّلين فقط في صفحة الاشتراك. اترك أي حقل فارغاً إذا كانت هذه الطريقة غير متاحة — لن تظهر للطلاب.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="رقم فودافون كاش" error={errors.vodafoneCashNumber?.message} htmlFor="s-vf">
            <Input id="s-vf" dir="ltr" className="text-start" placeholder="01012345678" {...register('vodafoneCashNumber')} />
          </Field>
          <Field label="عنوان إنستاباي" error={errors.instapayAddress?.message} htmlFor="s-instapay">
            <Input id="s-instapay" dir="ltr" className="text-start" placeholder="username@instapay" {...register('instapayAddress')} />
          </Field>
          <Field label="ملاحظة للطالب في صفحة الدفع" error={errors.paymentNotes?.message} required htmlFor="s-notes" className="sm:col-span-2">
            <Textarea id="s-notes" rows={2} {...register('paymentNotes')} />
          </Field>
        </div>
      </Card>

      {/* التواصل */}
      <Card className="p-5 sm:p-6">
        <h2 className="text-lg font-extrabold">التواصل</h2>
        <p className="mt-1 text-xs text-muted">تظهر في الفوتر وقسم «تواصل معنا». اترك أي حقل فارغاً لإخفائه.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="رقم الموبايل" error={errors.phone?.message} htmlFor="s-phone">
            <Input id="s-phone" dir="ltr" className="text-start" placeholder="01012345678" {...register('phone')} />
          </Field>
          <Field label="رقم واتساب" error={errors.whatsapp?.message} htmlFor="s-whatsapp">
            <Input id="s-whatsapp" dir="ltr" className="text-start" placeholder="01012345678" {...register('whatsapp')} />
          </Field>
          <Field label="رابط فيسبوك" error={errors.facebook?.message} htmlFor="s-facebook">
            <Input id="s-facebook" dir="ltr" className="text-start" placeholder="https://www.facebook.com/..." {...register('facebook')} />
          </Field>
          <Field label="رابط يوتيوب" error={errors.youtube?.message} htmlFor="s-youtube">
            <Input id="s-youtube" dir="ltr" className="text-start" placeholder="https://www.youtube.com/@..." {...register('youtube')} />
          </Field>
          <Field label="رابط تيليجرام" error={errors.telegram?.message} htmlFor="s-telegram" className="sm:col-span-2">
            <Input id="s-telegram" dir="ltr" className="text-start" placeholder="https://t.me/..." {...register('telegram')} />
          </Field>
        </div>
      </Card>

      {/* آراء الطلاب */}
      <Card className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <MessageSquareQuote className="h-5 w-5 text-gold-600 dark:text-gold-300" aria-hidden />
            آراء الطلاب
          </h2>
          <Button
            type="button"
            variant="subtle"
            size="sm"
            onClick={() => setTestimonials((current) => [...current, { id: generateId(8), name: '', grade: '', text: '', rating: 5 }])}
            icon={<Plus className="h-4 w-4" aria-hidden />}
          >
            إضافة رأي
          </Button>
        </div>
        <div className="mt-4 space-y-3">
          {testimonials.map((item, index) => (
            <div key={item.id} className="rounded-2xl border border-line p-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <Input
                  value={item.name}
                  placeholder="اسم الطالب"
                  onChange={(event) => {
                    const next = [...testimonials];
                    next[index] = { ...item, name: event.target.value };
                    setTestimonials(next);
                  }}
                  aria-label="اسم الطالب"
                />
                <Input
                  value={item.grade}
                  placeholder="الصف الدراسي"
                  onChange={(event) => {
                    const next = [...testimonials];
                    next[index] = { ...item, grade: event.target.value };
                    setTestimonials(next);
                  }}
                  aria-label="الصف الدراسي"
                />
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min={1}
                    max={5}
                    value={item.rating}
                    dir="ltr"
                    className="text-start"
                    onChange={(event) => {
                      const next = [...testimonials];
                      next[index] = { ...item, rating: Math.min(5, Math.max(1, Number(event.target.value) || 5)) };
                      setTestimonials(next);
                    }}
                    aria-label="التقييم من 5"
                  />
                  <Button type="button" variant="ghost" size="sm" className="text-red-500" onClick={() => setTestimonials(testimonials.filter((_, itemIndex) => itemIndex !== index))} aria-label="حذف الرأي">
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </Button>
                </div>
              </div>
              <Textarea
                className="mt-3"
                rows={2}
                value={item.text}
                placeholder="نص الرأي"
                onChange={(event) => {
                  const next = [...testimonials];
                  next[index] = { ...item, text: event.target.value };
                  setTestimonials(next);
                }}
                aria-label="نص الرأي"
              />
            </div>
          ))}
          {testimonials.length === 0 && <p className="text-sm text-muted">لا توجد آراء. أضف رأياً ليظهر في الصفحة الرئيسية.</p>}
        </div>
      </Card>

      {/* الأسئلة الشائعة */}
      <Card className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <HelpCircle className="h-5 w-5 text-gold-600 dark:text-gold-300" aria-hidden />
            الأسئلة الشائعة
          </h2>
          <Button
            type="button"
            variant="subtle"
            size="sm"
            onClick={() => setFaqs((current) => [...current, { id: generateId(8), question: '', answer: '' }])}
            icon={<Plus className="h-4 w-4" aria-hidden />}
          >
            إضافة سؤال
          </Button>
        </div>
        <div className="mt-4 space-y-3">
          {faqs.map((item, index) => (
            <div key={item.id} className="rounded-2xl border border-line p-4">
              <div className="flex items-center gap-2">
                <Input
                  value={item.question}
                  placeholder="السؤال"
                  onChange={(event) => {
                    const next = [...faqs];
                    next[index] = { ...item, question: event.target.value };
                    setFaqs(next);
                  }}
                  aria-label="السؤال"
                />
                <Button type="button" variant="ghost" size="sm" className="text-red-500" onClick={() => setFaqs(faqs.filter((_, itemIndex) => itemIndex !== index))} aria-label="حذف السؤال">
                  <Trash2 className="h-4 w-4" aria-hidden />
                </Button>
              </div>
              <Textarea
                className="mt-3"
                rows={2}
                value={item.answer}
                placeholder="الإجابة"
                onChange={(event) => {
                  const next = [...faqs];
                  next[index] = { ...item, answer: event.target.value };
                  setFaqs(next);
                }}
                aria-label="الإجابة"
              />
            </div>
          ))}
          {faqs.length === 0 && <p className="text-sm text-muted">لا توجد أسئلة شائعة.</p>}
        </div>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" variant="gold" size="lg" loading={isSubmitting} icon={<Save className="h-5 w-5" aria-hidden />}>
          حفظ كل الإعدادات
        </Button>
      </div>
    </form>

    {/* إدارة المشرفين — خارج نموذج الإعدادات حتى لا تتداخل النماذج */}
    <AdminsCard />
    </div>
  );
}
