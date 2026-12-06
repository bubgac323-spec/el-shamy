import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, LogIn, Lock, Mail, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { getAuthErrorMessage } from '@/lib/auth/types';
import { getErrorMessage } from '@/lib/errors';
import { isDemoMode } from '@/lib/backend';
import { DEMO_ADMIN, DEMO_STUDENT } from '@/lib/demo/seed';
import { login, sendPasswordReset } from '@/services/auth';
import { GoogleButton } from '@/components/auth/GoogleButton';
import { DEVICE_CONSENT_TEXT, hasDeviceConsent, saveDeviceConsent } from '@/lib/deviceConsent';
import { getUser } from '@/services/users';
import { loginSchema, type LoginValues } from '@/lib/validation';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { useAsync } from '@/hooks/useAsync';
import { getAdminClaim } from '@/services/adminSetup';
import { Alert, Button, Field, Input, Modal } from '@/components/ui';
import { BrandMark } from '@/components/layout/Logo';
import { PLATFORM_NAME } from '@/lib/constants';

export default function LoginPage() {
  const { notice, clearNotice } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);

  // يظهر رابط «إعداد المشرف» فقط إذا لم يُفعَّل حساب مشرف بعد
  const { data: adminClaim } = useAsync(getAdminClaim, []);

  useDocumentMeta({
    title: 'تسجيل الدخول',
    description: 'سجّل دخولك إلى منصة الشامي لمتابعة محاضراتك وامتحاناتك.',
    noIndex: true,
  });

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const redirect = searchParams.get('redirect');
  const doLogin = async (values: LoginValues) => {
    setServerError(null);
    clearNotice();
    try {
      const authUser = await login(values.email, values.password);
      // الحساب قد يكون بلا مستند users/{uid} بعد — يُنشئه AuthContext تلقائياً، وأي فشل يُعرض بكوده الحقيقي هناك
      const profile = await getUser(authUser.uid).catch(() => null);
      // أول دخول للحساب من أي جهاز: نوضّح شرط الجهاز الواحد مرة واحدة (بيتحفظ في localStorage)
      if (profile && !profile.deviceId && !hasDeviceConsent()) {
        saveDeviceConsent();
        toast.info(DEVICE_CONSENT_TEXT);
      }
      toast.success(`أهلاً بك يا ${(profile?.name ?? authUser.displayName ?? 'طالب').split(' ')[0]}!`);
      if (redirect && redirect.startsWith('/')) {
        navigate(redirect, { replace: true });
      } else {
        navigate(profile?.role === 'admin' ? '/admin' : '/dashboard', { replace: true });
      }
    } catch (error) {
      const code = (error as { code?: string }).code;
      const message = code ? getAuthErrorMessage(code) : getErrorMessage(error, 'تعذّر تسجيل الدخول. تأكد من البيانات وحاول مرة أخرى.');
      setServerError(message);
    }
  };

  const onSubmit = async (values: LoginValues) => {
    await doLogin(values);
  };

  const fillDemo = (email: string, password: string) => {
    // نكتب القيم عبر react-hook-form نفسها حتى تبقى حالة النموذج متطابقة مع ما يراه المستخدم
    setValue('email', email, { shouldValidate: true });
    setValue('password', password, { shouldValidate: true });
  };

  const handleReset = async () => {
    if (!resetEmail.trim()) {
      toast.error('أدخل بريدك الإلكتروني أولاً.');
      return;
    }
    setResetLoading(true);
    try {
      await sendPasswordReset(resetEmail.trim());
      toast.success('تم إرسال رابط استعادة كلمة المرور إلى بريدك الإلكتروني.');
      setResetOpen(false);
      setResetEmail('');
    } catch (error) {
      const code = (error as { code?: string }).code;
      toast.error(code ? getAuthErrorMessage(code) : getErrorMessage(error, 'تعذّر إرسال رابط الاستعادة.'));
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="grid min-h-[calc(100vh-5rem)] lg:grid-cols-12">
      <div className="hero-bg pattern-grid hidden flex-col justify-between p-10 text-white lg:col-span-5 lg:flex xl:p-14">
        <div>
          <div className="flex items-center gap-3">
            <BrandMark className="h-11 w-11" />
            <span className="text-2xl font-extrabold">{PLATFORM_NAME}</span>
          </div>
          <h1 className="mt-12 text-3xl font-black leading-snug text-white xl:text-4xl">أهلاً بعودتك إلى منصتك</h1>
          <p className="mt-4 max-w-md text-base leading-relaxed text-navy-100/85">
            تابع محاضراتك من حيث توقفت، راجع نتائج امتحاناتك، وشاهد ترتيبك بين زملائك.
          </p>
        </div>
        <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-gold-300" aria-hidden />
          <p className="text-xs leading-relaxed text-navy-100/80">
            حسابك محمي ومربوط بجهاز واحد فقط. لو دخلت من جهاز تاني الحساب مش هيفتح عليه، ولازم المستر يعمل «إعادة تعيين الجهاز» من صفحة الطلاب عشان تدخل من الجهاز الجديد.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-center px-4 py-10 sm:px-6 lg:col-span-7">
        <div className="w-full max-w-md">
          <div className="mb-6 lg:hidden">
            <BrandMark className="h-11 w-11" />
          </div>
          <h2 className="text-2xl font-black sm:text-3xl">تسجيل الدخول</h2>
          <p className="mt-2 text-sm text-muted">ليس لديك حساب؟ <Link to="/register" className="font-bold text-gold-700 hover:underline dark:text-gold-300">أنشئ حساباً جديداً</Link></p>

          {notice && (
            <Alert variant="warning" className="mt-5" title="تم إخراجك من الحساب">
              {notice}
            </Alert>
          )}
          {serverError && (
            <Alert variant="error" className="mt-5">
              {serverError}
            </Alert>
          )}

          {!notice && (
            <div className="mt-5">
              <GoogleButton
                onBeforeSignIn={() => {
                  if (hasDeviceConsent()) return true;
                  setConsentOpen(true);
                  return false;
                }}
                onSuccess={() => {
                  if (redirect && redirect.startsWith('/')) navigate(redirect, { replace: true });
                  else navigate('/dashboard', { replace: true });
                }}
              />
              <div className="mt-5 flex items-center gap-3" aria-hidden>
                <span className="h-px flex-1 bg-line" />
                <span className="text-xs font-semibold text-muted">أو بالبريد الإلكتروني</span>
                <span className="h-px flex-1 bg-line" />
              </div>
            </div>
          )}

          <form id="login-form" onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
            <Field label="البريد الإلكتروني" error={errors.email?.message} required htmlFor="email">
              <div className="relative">
                <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
                <Input
                  id="email"
                  type="email"
                  dir="ltr"
                  autoComplete="email"
                  placeholder="student@example.com"
                  className="ps-10 text-start"
                  invalid={Boolean(errors.email)}
                  {...register('email')}
                />
              </div>
            </Field>

            <Field label="كلمة المرور" error={errors.password?.message} required htmlFor="password">
              <div className="relative">
                <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  className="px-10 text-start"
                  invalid={Boolean(errors.password)}
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute end-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-muted hover:text-fg"
                  aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                </button>
              </div>
            </Field>

            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setResetOpen(true)}
                className="text-xs font-semibold text-muted underline-offset-2 hover:text-fg hover:underline"
              >
                نسيت كلمة المرور؟
              </button>
            </div>

            <Button type="submit" variant="gold" size="lg" fullWidth loading={isSubmitting} icon={<LogIn className="h-5 w-5" aria-hidden />}>
              تسجيل الدخول
            </Button>
          </form>

          {adminClaim && !adminClaim.claimed && (
            <p className="mt-6 text-center text-xs text-muted">
              تُنشئ المنصة لأول مرة؟{' '}
              <Link to="/setup" className="font-bold text-gold-700 hover:underline dark:text-gold-300">
                إعداد حساب المشرف
              </Link>
            </p>
          )}

          {isDemoMode && (
            <div className="mt-6 rounded-2xl border border-gold-300/60 bg-gold-50/60 p-4 dark:border-gold-400/30 dark:bg-gold-500/10">
              <p className="text-xs font-bold text-gold-800 dark:text-gold-200">حسابات للتجربة (وضع المعاينة)</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <Button type="button" variant="outline" size="sm" onClick={() => fillDemo(DEMO_STUDENT.email, DEMO_STUDENT.password)}>
                  حساب طالب
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => fillDemo(DEMO_ADMIN.email, DEMO_ADMIN.password)}>
                  حساب أدمن
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* موافقة «جهاز واحد» قبل أول دخول بجوجل */}
      <Modal
        open={consentOpen}
        onClose={() => setConsentOpen(false)}
        title="قبل ما تدخل بحساب جوجل"
        description="لازم توافق على شرط الجهاز الأول."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConsentOpen(false)}>
              إلغاء
            </Button>
            <Button
              variant="gold"
              onClick={() => {
                saveDeviceConsent();
                setConsentOpen(false);
                toast.success('تم تسجيل موافقتك. اضغط «المتابعة بحساب جوجل» تاني.');
              }}
            >
              موافق، كمّل
            </Button>
          </>
        }
      >
        <Alert variant="info" title="حسابك مربوط بجهاز واحد فقط">
          {DEVICE_CONSENT_TEXT}
        </Alert>
      </Modal>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="استعادة كلمة المرور"
        description="أدخل بريدك الإلكتروني وسنرسل لك رابطاً لإعادة تعيين كلمة المرور."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setResetOpen(false)} disabled={resetLoading}>
              إلغاء
            </Button>
            <Button variant="gold" onClick={() => void handleReset()} loading={resetLoading}>
              إرسال الرابط
            </Button>
          </>
        }
      >
        <Field label="البريد الإلكتروني" htmlFor="reset-email" required>
          <Input
            id="reset-email"
            type="email"
            dir="ltr"
            value={resetEmail}
            onChange={(event) => setResetEmail(event.target.value)}
            placeholder="student@example.com"
            className="text-start"
          />
        </Field>
      </Modal>
    </div>
  );
}
