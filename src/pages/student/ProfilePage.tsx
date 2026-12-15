import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, LogOut, MessageCircle, Save, ShieldCheck, Smartphone, User } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { PhoneTakenError, ensureVerificationCode, updateUserProfile } from '@/services/users';
import { getDeviceId, getDeviceLabel } from '@/lib/device';
import { GOVERNORATES, GRADES, ROLE_LABEL } from '@/lib/constants';
import { profileSchema, type ProfileValues } from '@/lib/validation';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { useInstallPrompt } from '@/hooks/useInstallPrompt';
import { Avatar, Badge, Button, Card, Field, Input, Select } from '@/components/ui';
import { formatDate, formatDateTime } from '@/lib/utils';
import { verificationWhatsappHref } from '@/lib/phone-verification';
import { getErrorMessage } from '@/lib/errors';

export default function ProfilePage() {
  const { profile, signOut } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const install = useInstallPrompt();
  const [deviceId, setDeviceId] = useState('');
  const [verifyCode, setVerifyCode] = useState('');

  useDocumentMeta({ title: 'الملف الشخصي', description: 'إدارة بيانات حسابك على منصة الشامي.', noIndex: true });

  useEffect(() => {
    setDeviceId(getDeviceId());
  }, []);

  // كود تأكيد الرقم على واتساب: بيتعمل أول مرة وبيفضل مع الحساب
  useEffect(() => {
    if (!profile) return;
    if (profile.verificationCode) {
      setVerifyCode(profile.verificationCode);
      return;
    }
    void ensureVerificationCode(profile.uid)
      .then(setVerifyCode)
      .catch(() => setVerifyCode(''));
  }, [profile]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: '', phone: '', parentPhone: '', grade: 'third', governorate: '' },
  });

  useEffect(() => {
    if (profile) {
      reset({
        name: profile.name,
        phone: profile.phone,
        parentPhone: profile.parentPhone,
        grade: profile.grade ?? 'third',
        governorate: profile.governorate,
      });
    }
  }, [profile, reset]);

  if (!profile) return null;

  const onSubmit = async (values: ProfileValues) => {
    try {
      await updateUserProfile(profile.uid, values);
      toast.success('تم حفظ بياناتك بنجاح.');
    } catch (error) {
      if (error instanceof PhoneTakenError) {
        toast.error(error.message);
        return;
      }
      toast.error(getErrorMessage(error, 'تعذّر حفظ البيانات.'));
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      toast.success('تم تسجيل الخروج.');
      navigate('/');
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر تسجيل الخروج.'));
    }
  };

  return (
    <div className="container-app max-w-4xl space-y-6 py-8 sm:py-10">
      <div className="flex items-center gap-4">
        <Avatar name={profile.name} size="xl" />
        <div>
          <h1 className="text-xl font-black sm:text-2xl">{profile.name}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <Badge variant="gold">{ROLE_LABEL[profile.role]}</Badge>
            <span className="text-sm text-muted" dir="ltr">
              {profile.email}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">عضو منذ {formatDate(profile.createdAt)}</p>
        </div>
      </div>

      <Card className="p-5 sm:p-7">
        <h2 className="flex items-center gap-2 text-lg font-extrabold">
          <User className="h-5 w-5 text-gold-600 dark:text-gold-300" aria-hidden />
          البيانات الشخصية
        </h2>
        <form onSubmit={handleSubmit(onSubmit)} className="mt-5 grid gap-4 sm:grid-cols-2" noValidate>
          <Field label="الاسم بالكامل" error={errors.name?.message} required htmlFor="profile-name" className="sm:col-span-2">
            <Input id="profile-name" invalid={Boolean(errors.name)} {...register('name')} />
          </Field>

          <Field label="رقم موبايل الطالب" error={errors.phone?.message} required htmlFor="profile-phone">
            <Input id="profile-phone" type="tel" dir="ltr" inputMode="numeric" className="text-start" invalid={Boolean(errors.phone)} {...register('phone')} />
          </Field>

          <Field label="رقم موبايل ولي الأمر" error={errors.parentPhone?.message} required htmlFor="profile-parent">
            <Input id="profile-parent" type="tel" dir="ltr" inputMode="numeric" className="text-start" invalid={Boolean(errors.parentPhone)} {...register('parentPhone')} />
          </Field>

          <Field label="الصف الدراسي" error={errors.grade?.message} required htmlFor="profile-grade">
            <Select id="profile-grade" invalid={Boolean(errors.grade)} {...register('grade')}>
              {GRADES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="المحافظة" error={errors.governorate?.message} required htmlFor="profile-governorate">
            <Select id="profile-governorate" invalid={Boolean(errors.governorate)} {...register('governorate')}>
              <option value="">اختر المحافظة</option>
              {GOVERNORATES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
          </Field>

          <div className="sm:col-span-2">
            <Button type="submit" variant="gold" loading={isSubmitting} disabled={!isDirty} icon={<Save className="h-4 w-4" aria-hidden />}>
              حفظ التعديلات
            </Button>
          </div>
        </form>
      </Card>


      <Card className="p-5 sm:p-7">
        <h2 className="flex items-center gap-2 text-lg font-extrabold">
          <MessageCircle className="h-5 w-5 text-gold-600 dark:text-gold-300" aria-hidden />
          تأكيد رقمك على واتساب
        </h2>
        {profile.phoneStatus === 'verified' ? (
          <p className="mt-2 flex items-center gap-2 text-sm font-bold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4" aria-hidden />
            رقمك مؤكد{profile.phoneVerifiedAt ? ` — ${formatDateTime(profile.phoneVerifiedAt)}` : ''}
          </p>
        ) : (
          <>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {profile.phoneStatus === 'rejected'
                ? 'الرسالة اللي وصلت للمستر ما اتطابقتش. ابعت الرسالة تاني بالكود اللي تحت.'
                : 'ابعت الرسالة اللي تحت من واتسابك للمستر، وهو هيأكد رقمك. حسابك شغّال عادي قبل التأكيد كمان.'}
            </p>
            {verifyCode ? (
              <>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <span className="rounded-xl border border-line bg-surface-2 px-4 py-2 text-lg font-black tracking-widest tabular" dir="ltr">
                    {verifyCode}
                  </span>
                  <a
                    href={verificationWhatsappHref(profile.name, verifyCode)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white transition-colors hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden />
                    تأكيد الرقم على واتساب
                  </a>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  هيفتح واتساب عندك والرسالة مكتوبة وجاهزة، ابعتها زي ما هي من رقمك.
                </p>
              </>
            ) : (
              <p className="mt-3 text-sm text-muted">
                تأكيد الرقم على واتساب هيتفعّل بعد ما قواعد المشروع تتحدّث من لوحة Firebase.
              </p>
            )}
          </>
        )}
      </Card>

      <Card className="p-5 sm:p-7">
        <h2 className="flex items-center gap-2 text-lg font-extrabold">
          <Smartphone className="h-5 w-5 text-gold-600 dark:text-gold-300" aria-hidden />
          الجهاز المسجّل
        </h2>
        <p className="mt-2 flex items-start gap-2 text-sm leading-relaxed text-muted">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-gold-600 dark:text-gold-300" aria-hidden />
          حسابك مربوط بجهاز واحد فقط. لو دخلت من جهاز تاني الحساب مش هيفتح عليه، ولازم المستر يعمل «إعادة تعيين الجهاز» من صفحة الطلاب عشان تدخل من الجهاز الجديد.
        </p>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-surface-2 p-3">
            <dt className="text-xs text-muted">الجهاز الحالي</dt>
            <dd className="mt-1 text-sm font-bold">{profile.deviceLabel ?? getDeviceLabel()}</dd>
          </div>
          <div className="rounded-xl bg-surface-2 p-3">
            <dt className="text-xs text-muted">معرّف الجهاز</dt>
            <dd className="mt-1 truncate font-mono text-xs" dir="ltr">
              {deviceId || '—'}
            </dd>
          </div>
          <div className="rounded-xl bg-surface-2 p-3">
            <dt className="text-xs text-muted">آخر تحديث للجهاز</dt>
            <dd className="mt-1 text-sm font-bold">{formatDateTime(profile.deviceUpdatedAt)}</dd>
          </div>
          <div className="rounded-xl bg-surface-2 p-3">
            <dt className="text-xs text-muted">رصيد النقاط</dt>
            <dd className="mt-1 text-sm font-bold tabular">{profile.points} نقطة</dd>
          </div>
        </dl>
      </Card>

      <Card className="p-5 sm:p-7">
        <h2 className="text-lg font-extrabold">إجراءات الحساب</h2>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          {install.canInstall && (
            <Button variant="outline" onClick={() => void install.promptInstall()}>
              تثبيت التطبيق على الجهاز
            </Button>
          )}
          <Button variant="danger" onClick={() => void handleSignOut()} icon={<LogOut className="h-4 w-4" aria-hidden />}>
            تسجيل الخروج
          </Button>
        </div>
      </Card>
    </div>
  );
}
