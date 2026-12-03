import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Eye, EyeOff, Lock, Mail, Phone, ShieldCheck, User, UserPlus } from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { getAuthErrorMessage } from '@/lib/auth/types';
import { getErrorMessage } from '@/lib/errors';
import { register as registerAccount } from '@/services/auth';
import { getAdminClaim } from '@/services/adminSetup';
import { registerSchema, type RegisterValues } from '@/lib/validation';
import { GOVERNORATES, GRADES } from '@/lib/constants';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { Alert, Button, Checkbox, Field, Input, Select } from '@/components/ui';
import { BrandMark } from '@/components/layout/Logo';
import { PLATFORM_NAME } from '@/lib/constants';

export default function RegisterPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  useDocumentMeta({
    title: 'إنشاء حساب جديد',
    description: 'أنشئ حسابك على منصة الشامي وابدأ الاشتراك في كورسات اللغة الإنجليزية.',
    noIndex: true,
  });

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      parentPhone: '',
      grade: 'third',
      governorate: '',
      password: '',
      confirmPassword: '',
      terms: false,
    },
  });

  const password = watch('password');
  const strength = [
    password.length >= 8,
    /[A-Za-z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;

  const onSubmit = async (values: RegisterValues) => {
    setServerError(null);
    try {
      // أول حساب يُسجَّل في منصة جديدة: بعد التسجيل يُفتح له إعداد المشرف بدل لوحة الطالب.
      // نحدّد الوجهة قبل التسجيل ونكتبها في ?redirect= حتى يتفق معها التحويل التلقائي لصفحة الضيف.
      const claim = await getAdminClaim().catch(() => null);
      const destination = claim && !claim.claimed ? '/setup' : '/dashboard';
      if (destination !== '/dashboard') {
        navigate(`/register?redirect=${encodeURIComponent(destination)}`, { replace: true });
      }
      await registerAccount(values);
      toast.success('تم إنشاء حسابك بنجاح! مرحباً بك في المنصة.');
      navigate(destination, { replace: true });
    } catch (error) {
      const code = (error as { code?: string }).code;
      setServerError(code ? getAuthErrorMessage(code) : getErrorMessage(error, 'تعذّر إنشاء الحساب. حاول مرة أخرى.'));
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
          <h1 className="mt-12 text-3xl font-black leading-snug text-white xl:text-4xl">انضم الآن وابدأ رحلة التفوق</h1>
          <ul className="mt-8 space-y-4 text-sm">
            {[
              'محاضرات مسجّلة تشاهدها في أي وقت',
              'امتحان إلكتروني بعد كل محاضرة بتصحيح فوري',
              'نقاط وترتيب على مستوى كل كورس',
              'متابعة حضورك في مجموعات السنتر',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-gold-400" aria-hidden />
                <span className="leading-relaxed text-navy-100/90">{item}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-gold-300" aria-hidden />
          <p className="text-xs leading-relaxed text-navy-100/80">
            بياناتك محفوظة بسرية تامة ولا تُشارك مع أي طرف. يُستخدم رقم ولي الأمر للتواصل فقط عند الحاجة.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-center px-4 py-10 sm:px-6 lg:col-span-7">
        <div className="w-full max-w-2xl">
          <div className="mb-6 lg:hidden">
            <BrandMark className="h-11 w-11" />
          </div>
          <h2 className="text-2xl font-black sm:text-3xl">إنشاء حساب جديد</h2>
          <p className="mt-2 text-sm text-muted">
            لديك حساب بالفعل؟ <Link to="/login" className="font-bold text-gold-700 hover:underline dark:text-gold-300">سجّل الدخول</Link>
          </p>

          {serverError && (
            <Alert variant="error" className="mt-5">
              {serverError}
            </Alert>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="الاسم بالكامل" error={errors.name?.message} required htmlFor="name" className="sm:col-span-2">
                <div className="relative">
                  <User className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
                  <Input id="name" autoComplete="name" placeholder="مثال: أحمد محمد علي" className="ps-10" invalid={Boolean(errors.name)} {...register('name')} />
                </div>
              </Field>

              <Field label="البريد الإلكتروني" error={errors.email?.message} required htmlFor="reg-email" className="sm:col-span-2">
                <div className="relative">
                  <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
                  <Input
                    id="reg-email"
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

              <Field label="رقم موبايل الطالب" error={errors.phone?.message} required htmlFor="phone">
                <div className="relative">
                  <Phone className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
                  <Input
                    id="phone"
                    type="tel"
                    dir="ltr"
                    inputMode="numeric"
                    autoComplete="tel"
                    placeholder="01012345678"
                    className="ps-10 text-start"
                    invalid={Boolean(errors.phone)}
                    {...register('phone')}
                  />
                </div>
              </Field>

              <Field label="رقم موبايل ولي الأمر" error={errors.parentPhone?.message} required htmlFor="parentPhone">
                <div className="relative">
                  <Phone className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
                  <Input
                    id="parentPhone"
                    type="tel"
                    dir="ltr"
                    inputMode="numeric"
                    placeholder="01112345678"
                    className="ps-10 text-start"
                    invalid={Boolean(errors.parentPhone)}
                    {...register('parentPhone')}
                  />
                </div>
              </Field>

              <Field label="الصف الدراسي" error={errors.grade?.message} required htmlFor="grade">
                <Select id="grade" invalid={Boolean(errors.grade)} {...register('grade')}>
                  {GRADES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="المحافظة" error={errors.governorate?.message} required htmlFor="governorate">
                <Select id="governorate" invalid={Boolean(errors.governorate)} {...register('governorate')}>
                  <option value="">اختر المحافظة</option>
                  {GOVERNORATES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="كلمة المرور" error={errors.password?.message} required htmlFor="reg-password" className="sm:col-span-2">
                <div className="relative">
                  <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
                  <Input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="new-password"
                    placeholder="8 أحرف على الأقل"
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
                <div className="mt-2 flex gap-1.5" aria-hidden>
                  {[0, 1, 2, 3].map((index) => (
                    <span
                      key={index}
                      className={`h-1.5 flex-1 rounded-full transition-colors ${
                        index < strength ? (strength <= 2 ? 'bg-amber-400' : 'bg-emerald-500') : 'bg-line'
                      }`}
                    />
                  ))}
                </div>
              </Field>

              <Field label="تأكيد كلمة المرور" error={errors.confirmPassword?.message} required htmlFor="confirmPassword" className="sm:col-span-2">
                <div className="relative">
                  <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
                  <Input
                    id="confirmPassword"
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="new-password"
                    placeholder="أعد كتابة كلمة المرور"
                    className="ps-10 text-start"
                    invalid={Boolean(errors.confirmPassword)}
                    {...register('confirmPassword')}
                  />
                </div>
              </Field>
            </div>

            <Checkbox
              id="terms"
              error={errors.terms?.message}
              label="أوافق على شروط الاستخدام وسياسة الخصوصية، وأتعهد بصحة البيانات المُدخلة."
              {...register('terms')}
            />

            <Button type="submit" variant="gold" size="lg" fullWidth loading={isSubmitting} icon={<UserPlus className="h-5 w-5" aria-hidden />}>
              إنشاء الحساب
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
