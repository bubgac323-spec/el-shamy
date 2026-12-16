import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, CheckCircle2, Copy, CreditCard, ImagePlus, Info, ShieldCheck, Smartphone, Upload, Wallet } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { usePaymentSettings } from '@/hooks/usePaymentSettings';
import { getCourseBundle, invalidateCourseBundle } from '@/services/courses';
import { getMySubscriptions, isSubscriptionActive, subscriptionDurationLabel } from '@/services/subscriptions';
import { countPendingRequests, hasPendingRequest, paymentService, submitPayment } from '@/services/payments';
import { prepareReceipt } from '@/services/files';
import { isProfileComplete } from '@/services/users';
import { MAX_PENDING_PAYMENT_REQUESTS, MAX_RECEIPT_BYTES, PAYMENT_METHOD_LABEL } from '@/lib/constants';
import { checkoutSchema, type CheckoutValues } from '@/lib/validation';
import { useAsync } from '@/hooks/useAsync';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, ErrorState, PageLoader } from '@/components/ui';
import { cn, courseImageUrl, formatCurrency, formatFileSize, formatPhone } from '@/lib/utils';
import { getErrorMessage, isUnavailableError } from '@/lib/errors';
import type { Course, PaymentMethod } from '@/types/models';

interface CheckoutData {
  course: Course;
  alreadyEnrolled: boolean;
  pending: boolean;
  /** عدد الطلبات المفتوحة للطالب — الحد الأقصى في MAX_PENDING_PAYMENT_REQUESTS */
  pendingCount: number;
}

async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

const CHECKOUT_LOAD_TIMEOUT_MS = 25_000;

/** يرفض بعد المهلة بدل ما الصفحة تفضل معلّقة على «جاري التجهيز» للأبد */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('تعذّر تحميل بيانات الكورس. تحقّق من الاتصال ثم أعد المحاولة.'));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export default function CheckoutPage() {
  const { courseId = '' } = useParams();
  const { profile } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { data: settings } = usePaymentSettings();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  // قراءة عالقة (شبكة أو كاش) ما تسيبش الصفحة على «جاري التجهيز» للأبد: مهلة، ثم رسالة وزر إعادة محاولة
  const loadCheckout = async (): Promise<CheckoutData | null> => {
    if (!profile) throw new Error('سجّل الدخول أولاً.');
    const [bundle, subscriptions, pending, pendingCount] = await Promise.all([
      // كورس غير منشور أو غير موجود → حالة فارغة ودّية بدل رسالة خطأ
      getCourseBundle(courseId).catch((err: unknown) => {
        if (isUnavailableError(err)) return null;
        throw err;
      }),
      getMySubscriptions(profile.uid),
      hasPendingRequest(profile.uid, courseId),
      countPendingRequests(profile.uid),
    ]);
    if (!bundle) return null;
    const subscription = subscriptions.find((item) => item.courseId === courseId) ?? null;
    // العدّاد نتيجة مباشرة من الخدمة — لا نمرّره بـ ?? 0 حتى لا يختفي تحذير الحد عند أي فشل
    return { course: bundle.course, alreadyEnrolled: isSubscriptionActive(subscription), pending, pendingCount };
  };

  const { data, loading, error, reload } = useAsync<CheckoutData | null>(() => {
    return withTimeout(loadCheckout(), CHECKOUT_LOAD_TIMEOUT_MS).catch((err: unknown) => {
      // مهلة معناها أن الكاش قد يحمل وعداً لم ينتهِ — نبطله حتى تعمل إعادة المحاولة فعلاً
      invalidateCourseBundle(courseId);
      throw err;
    });
  }, [courseId, profile?.uid]);

  useDocumentMeta({ title: data ? `الاشتراك في ${data.course.title}` : 'الاشتراك', description: 'إتمام الاشتراك في الكورس.', noIndex: true });

  const {
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutValues>({ resolver: zodResolver(checkoutSchema), defaultValues: { method: 'vodafone_cash' } });

  const method = watch('method') as PaymentMethod;
  const instructions = useMemo(() => {
    if (!data || !settings) return null;
    return paymentService.active.getInstructions(data.course, settings, method);
  }, [data, settings, method]);

  // وسيلة التحويل متاحة فقط إذا ضبط المستر رقمها/عنوانها من الإعدادات
  const methodTargets = useMemo(() => {
    const targets: Partial<Record<PaymentMethod, string>> = {};
    if (!data || !settings) return targets;
    for (const item of paymentService.active.getMethods()) {
      targets[item] = paymentService.active.getInstructions(data.course, settings, item).target.trim();
    }
    return targets;
  }, [data, settings]);
  const transferReady = Boolean(methodTargets[method]);
  // كورس مجاني (سعره 0): مسار كامل بدون تحويل ولا إيصال ولا مراجعة
  const isFree = Boolean(data && data.course.price <= 0);

  useEffect(() => {
    return () => {
      if (receiptPreview) URL.revokeObjectURL(receiptPreview);
    };
  }, [receiptPreview]);

  const handleFile = (file: File | undefined) => {
    setReceiptError(null);
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type.toLowerCase())) {
      setReceiptError('يُرجى اختيار صورة للإيصال بصيغة JPG أو PNG أو WEBP.');
      return;
    }
    if (file.size > MAX_RECEIPT_BYTES) {
      setReceiptError(`حجم الصورة كبير (${formatFileSize(file.size)}). الحد الأقصى 3 ميجابايت.`);
      return;
    }
    if (receiptPreview) URL.revokeObjectURL(receiptPreview);
    setReceiptFile(file);
    setReceiptPreview(URL.createObjectURL(file));
  };

  const onSubmit = async (values: CheckoutValues) => {
    if (!data || !profile) return;
    if (!isProfileComplete(profile)) {
      toast.error('أكمل بيانات حسابك أولاً (رقم الموبايل والصف الدراسي).');
      return;
    }
    if (tooManyPending) {
      toast.error(`لديك ${pendingCount} طلبات قيد المراجعة — الحد الأقصى ${MAX_PENDING_PAYMENT_REQUESTS}. انتظر رد الإدارة أو ألغِ طلباً أولاً.`);
      return;
    }
    if (!receiptFile) {
      setReceiptError('أرفق صورة إيصال التحويل أولاً.');
      return;
    }
    setReceiptError(null);
    setUploading(true);
    try {
      // بدون Firebase Storage: الإيصال صورة تُضغط داخل المتصفح وتُحفظ داخل الطلب نفسه.
      // لا نقبل روابط خارجية حتى لا تتحول إلى صفحة يمكن أن يفتحها المستر بالخطأ.
      const receiptUrl = await prepareReceipt(receiptFile);
      const submission = await submitPayment({
        user: profile,
        course: data.course,
        method: values.method,
        receiptUrl,
      });
      setSubmittedId(submission.requestId);
      toast.success('تم إرسال طلب الاشتراك بنجاح. سيتم مراجعته قريباً.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'تعذّر إرسال الطلب. حاول مرة أخرى.'));
    } finally {
      setUploading(false);
    }
  };

  if (loading && !data) return <PageLoader label="جاري تجهيز صفحة الاشتراك..." />;
  if (error) {
    return (
      <div className="container-app py-12">
        <ErrorState message={error} onRetry={reload} />
        <div className="mt-4 text-center">
          <ButtonLink to="/courses" variant="outline">
            تصفّح الكورسات
          </ButtonLink>
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="container-app py-12">
        <EmptyState
          icon={<CreditCard className="h-7 w-7" aria-hidden />}
          title="الكورس غير متاح"
          description="قد يكون الكورس غير منشور حالياً أو تم حذفه. تصفّح الكورسات المتاحة للاشتراك."
          action={
            <ButtonLink to="/courses" variant="gold">
              تصفّح الكورسات
            </ButtonLink>
          }
        />
      </div>
    );
  }

  const { course, alreadyEnrolled, pending, pendingCount } = data;
  const tooManyPending = pendingCount >= MAX_PENDING_PAYMENT_REQUESTS;

  if (alreadyEnrolled && !submittedId) {
    return (
      <div className="container-app max-w-2xl py-12">
        <Card className="p-8 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" aria-hidden />
          <h1 className="mt-4 text-xl font-extrabold">أنت مشترك بالفعل في هذا الكورس</h1>
          <p className="mt-2 text-sm text-muted">يمكنك متابعة المحاضرات وحل الامتحانات الآن.</p>
          <ButtonLink to={`/courses/${course.id}`} variant="gold" className="mt-6">
            الذهاب للكورس
          </ButtonLink>
        </Card>
      </div>
    );
  }

  if (submittedId) {
    return (
      <div className="container-app max-w-2xl py-12">
        <Card className="p-8 text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300">
            <CheckCircle2 className="h-8 w-8" aria-hidden />
          </span>
          <h1 className="mt-4 text-2xl font-black">تم استلام طلبك بنجاح</h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
            طلبك الآن <strong className="text-fg">قيد المراجعة</strong>. بعد التأكد من التحويل سيتم تفعيل الكورس فوراً وسيصلك إشعار.
          </p>
          <div className="mt-4 flex justify-center">
            <Badge variant="warning">قيد المراجعة</Badge>
          </div>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <ButtonLink to="/dashboard/payments" variant="gold">
              متابعة حالة الطلب
            </ButtonLink>
            <ButtonLink to="/dashboard" variant="outline">
              لوحة الطالب
            </ButtonLink>
          </div>
        </Card>
      </div>
    );
  }

  if (isFree) {
    // كورس مجاني (سعره 0): مفيش تحويل ولا إيصال ولا مراجعة — بس لازم كود تفعيل،
    // لأن قواعد Firestore ما بتسمحش للطالب بإنشاء اشتراك بنفسه (الاشتراك بالكود فقط).
    return (
      <div className="container-app max-w-2xl py-8 sm:py-12">
        <Link to={`/courses/${course.id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-fg">
          <ArrowRight className="h-4 w-4" aria-hidden />
          العودة للكورس
        </Link>
        <Card className="mt-4 p-6 sm:p-8">
          <Badge variant="success">مجاني</Badge>
          <h1 className="mt-3 text-2xl font-black">{course.title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">{course.subtitle}</p>
          <p className="mt-4 text-sm text-muted">المدة: {subscriptionDurationLabel(course)}</p>
          <Alert variant="info" className="mt-5" title="كورس مجاني — بيتفعّل بكود التفعيل">
            اكتب كود التفعيل من لوحة الطالب وهيفتح الكورس فوراً، من غير دفع ولا إيصال ولا انتظار مراجعة.
          </Alert>
          <ButtonLink to="/dashboard" variant="gold" size="lg" fullWidth className="mt-6">
            افتح لوحة الطالب واكتب الكود
          </ButtonLink>
        </Card>
      </div>
    );
  }

  return (
    <div className="pb-20">
      <div className="border-b border-line bg-surface">
        <div className="container-app py-3">
          <Link to={`/courses/${course.id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-fg">
            <ArrowRight className="h-4 w-4" aria-hidden />
            العودة للكورس
          </Link>
        </div>
      </div>

      <div className="container-app mt-8 grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h1 className="text-2xl font-black sm:text-3xl">الاشتراك في الكورس</h1>
          <p className="mt-2 text-sm text-muted">اتبع الخطوات بالأسفل لإتمام الاشتراك وتفعيل الكورس.</p>

          {tooManyPending && (
            <Alert variant="error" className="mt-5" title={`وصلت للحد الأقصى (${MAX_PENDING_PAYMENT_REQUESTS} طلبات قيد المراجعة)`}>
              لا يمكن إرسال طلب جديد قبل مراجعة الطلبات الحالية. ألغِ طلباً من{' '}
              <Link to="/dashboard/payments" className="font-bold underline">
                صفحة طلبات الدفع
              </Link>{' '}
              ثم أعد المحاولة.
            </Alert>
          )}

          {pending && !tooManyPending && (
            <Alert variant="warning" className="mt-5" title="لديك طلب قيد المراجعة لهذا الكورس">
              انتظر مراجعة الطلب الحالي قبل إرسال طلب جديد. يمكنك متابعة حالته من{' '}
              <Link to="/dashboard/payments" className="font-bold underline">
                صفحة طلبات الدفع
              </Link>
              .
            </Alert>
          )}

          {profile && !isProfileComplete(profile) && (
            <Alert variant="warning" className="mt-5" title="أكمل بيانات حسابك أولاً">
              رقم الموبايل والصف الدراسي والمحافظة مطلوبة لإرسال طلب الاشتراك.
              <div className="mt-3">
                <ButtonLink to="/dashboard/profile" variant="outline" size="sm">
                  إكمال البيانات
                </ButtonLink>
              </div>
            </Alert>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-6" noValidate>
            {/* 1) طريقة التحويل */}
            <Card className="p-5 sm:p-6">
              <h2 className="flex items-center gap-2 text-base font-extrabold">
                <Wallet className="h-5 w-5 text-gold-600 dark:text-gold-300" aria-hidden />
                1. اختر طريقة التحويل
              </h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="طريقة التحويل">
                {paymentService.active.getMethods().map((item) => {
                  const selected = method === item;
                  const available = Boolean(methodTargets[item]);
                  return (
                    <button
                      key={item}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={!available}
                      onClick={() => setValue('method', item, { shouldValidate: true })}
                      className={cn(
                        'flex items-center gap-3 rounded-2xl border p-4 text-start transition-all',
                        selected ? 'border-accent bg-gold-50 shadow-sm dark:bg-gold-500/10' : 'border-line hover:border-accent/50',
                        !available && 'cursor-not-allowed opacity-60 hover:border-line',
                      )}
                    >
                      <span className={cn('grid h-10 w-10 place-items-center rounded-xl', selected ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-muted')}>
                        {item === 'vodafone_cash' ? <Smartphone className="h-5 w-5" aria-hidden /> : <CreditCard className="h-5 w-5" aria-hidden />}
                      </span>
                      <span className="text-sm font-bold">
                        {PAYMENT_METHOD_LABEL[item]}
                        {!available && <span className="block text-xs font-normal text-muted">غير متاح حالياً</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
              {errors.method && <p className="mt-2 text-xs font-medium text-red-600">{errors.method.message}</p>}

              {settings && !transferReady && (
                <Alert variant="warning" className="mt-5" title="بيانات التحويل غير متاحة حالياً">
                  لم تُضبط بيانات التحويل لهذه الطريقة بعد. اختر طريقة أخرى أو تواصل مع إدارة المنصة لإتمام الاشتراك.
                </Alert>
              )}

              {instructions && transferReady && (
                <div className="mt-5 rounded-2xl border border-gold-300/60 bg-gold-50/60 p-4 dark:border-gold-400/30 dark:bg-gold-500/10">
                  <p className="text-xs font-semibold text-muted">حوّل مبلغ {formatCurrency(instructions.amount)} إلى</p>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <p className="truncate text-lg font-black tabular text-fg" dir="ltr">
                      {instructions.method === 'vodafone_cash' ? formatPhone(instructions.target) : instructions.target}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      icon={<Copy className="h-4 w-4" aria-hidden />}
                      onClick={() => {
                        void copyText(instructions.target).then((ok) =>
                          ok ? toast.success('تم نسخ الرقم.') : toast.error('تعذّر النسخ. انسخ الرقم يدوياً.'),
                        );
                      }}
                    >
                      نسخ
                    </Button>
                  </div>
                  <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-muted">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                    {instructions.notes}
                  </p>
                </div>
              )}
            </Card>

            {/* 2) الإيصال */}
            <Card className="p-5 sm:p-6">
              <h2 className="text-base font-extrabold">2. أرفق صورة الإيصال</h2>
              <p className="mt-1 text-xs text-muted">صورة واضحة لرسالة التحويل أو لقطة شاشة من تطبيق إنستاباي.</p>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(event) => handleFile(event.target.files?.[0])}
                aria-label="اختر صورة الإيصال"
              />

              {receiptPreview ? (
                <div className="mt-4">
                  <img src={receiptPreview} alt="معاينة الإيصال" className="max-h-72 w-full rounded-2xl border border-line object-contain" />
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <span className="truncate text-xs text-muted">{receiptFile?.name}</span>
                    <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                      تغيير الصورة
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-4 flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line bg-surface-2/40 px-6 py-10 text-center transition-colors hover:border-accent/60 hover:bg-surface-2"
                >
                  <ImagePlus className="h-8 w-8 text-muted" aria-hidden />
                  <span className="text-sm font-bold text-fg">اضغط لاختيار صورة الإيصال</span>
                  <span className="text-xs text-muted">JPG أو PNG — بحد أقصى 3 ميجابايت</span>
                </button>
              )}
              <p className="mt-3 flex items-start gap-1.5 text-xs text-muted">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden />
                الإيصال يُحفظ كصورة داخل طلبك ولا يمكن استبداله برابط خارجي. تأكد أن الصورة تخصّ التحويل فعلاً.
              </p>
              {receiptError && <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{receiptError}</p>}
            </Card>

            <Button
              type="submit"
              variant="gold"
              size="lg"
              fullWidth
              loading={isSubmitting || uploading}
              disabled={pending || tooManyPending || !transferReady}
              icon={<Upload className="h-5 w-5" aria-hidden />}
            >
              إرسال طلب الاشتراك
            </Button>
            {pending && <p className="text-center text-xs text-muted">لا يمكن إرسال طلب جديد أثناء وجود طلب قيد المراجعة.</p>}
            {!pending && !transferReady && (
              <p className="text-center text-xs text-muted">لا يمكن إرسال الطلب قبل توفر بيانات التحويل.</p>
            )}
          </form>
        </div>

        {/* ملخص الكورس */}
        <aside className="lg:col-span-5">
          <Card className="overflow-hidden lg:sticky lg:top-24">
            <img src={courseImageUrl(course.imageUrl)} alt={course.title} className="aspect-[16/9] w-full object-cover" loading="lazy" decoding="async" />
            <div className="p-5 sm:p-6">
              <Badge variant="gold">{subscriptionDurationLabel(course)}</Badge>
              <h2 className="mt-3 text-lg font-extrabold">{course.title}</h2>
              <p className="mt-1 text-sm text-muted">{course.subtitle}</p>
              <div className="mt-4 flex items-center justify-between border-t border-line pt-4">
                <span className="text-sm font-semibold text-muted">الإجمالي</span>
                <span className="text-2xl font-black tabular text-fg">{formatCurrency(course.price)}</span>
              </div>
              <ul className="mt-5 space-y-2.5 text-xs leading-relaxed text-muted">
                <li className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-gold-600 dark:text-gold-300" aria-hidden />
                  يتم تفعيل الكورس فور مراجعة الطلب من إدارة المنصة.
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-gold-600 dark:text-gold-300" aria-hidden />
                  في حالة رفض الطلب يظهر لك السبب ويمكنك إرسال طلب جديد.
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-gold-600 dark:text-gold-300" aria-hidden />
                  بيانات الإيصال سرية ولا يطلع عليها سوى إدارة المنصة.
                </li>
              </ul>
              <Button variant="ghost" size="sm" className="mt-4 w-full" onClick={() => navigate('/courses')}>
                اختيار كورس آخر
              </Button>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
