import { z } from 'zod';
import { isImageDataUrl, isValidEgyptianPhone } from './utils';
import { extractYouTubeId } from './youtube';

export const GRADE_VALUES = [
  'p1',
  'p2',
  'p3',
  'p4',
  'p5',
  'p6',
  'prep1',
  'prep2',
  'prep3',
  'first',
  'second',
  'third',
] as const;

/** صف الكورس: التسعة + «كل الصفوف» */
export const COURSE_GRADE_VALUES = [...GRADE_VALUES, 'all'] as const;


const email = z
  .string()
  .trim()
  .min(1, 'البريد الإلكتروني مطلوب')
  .email('أدخل بريداً إلكترونياً صحيحاً');

const egyptianPhone = z
  .string()
  .trim()
  .min(1, 'رقم الموبايل مطلوب')
  .refine(isValidEgyptianPhone, 'أدخل رقم موبايل مصري صحيح مكوّن من 11 رقم ويبدأ بـ 01');

/** رقم ولي الأمر برسايل خاصة بيه، عشان الرسالة تقول للطالب أنهي خانة فيها المشكلة */
const parentEgyptianPhone = z
  .string()
  .trim()
  .min(1, 'رقم موبايل ولي الأمر مطلوب')
  .refine(isValidEgyptianPhone, 'أدخل رقم موبايل ولي الأمر بشكل صحيح مكوّن من 11 رقم ويبدأ بـ 01');

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'كلمة المرور مطلوبة'),
});

export type LoginValues = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(5, 'اكتب الاسم بالكامل')
      .refine((value) => value.split(/\s+/).length >= 3, 'اكتب الاسم ثلاثياً على الأقل (الاسم واسم الأب والعائلة)'),
    email,
    phone: egyptianPhone,
    parentPhone: parentEgyptianPhone,
    grade: z.enum(GRADE_VALUES, { errorMap: () => ({ message: 'اختر الصف الدراسي' }) }),
    governorate: z.string().min(1, 'اختر المحافظة'),
    password: z
      .string()
      .min(8, 'كلمة المرور يجب ألا تقل عن 8 أحرف')
      .regex(/[A-Za-z]/, 'كلمة المرور يجب أن تحتوي على حرف واحد على الأقل')
      .regex(/\d/, 'كلمة المرور يجب أن تحتوي على رقم واحد على الأقل'),
    confirmPassword: z.string().min(1, 'تأكيد كلمة المرور مطلوب'),
    terms: z.boolean().refine((value) => value, 'يجب الموافقة على شروط الاستخدام وسياسة الخصوصية'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'كلمتا المرور غير متطابقتين',
  })
  .refine((data) => data.phone.replace(/\D/g, '') !== data.parentPhone.replace(/\D/g, ''), {
    path: ['parentPhone'],
    message: 'رقم ولي الأمر يجب أن يختلف عن رقم الطالب',
  });

export type RegisterValues = z.infer<typeof registerSchema>;

export const forgotPasswordSchema = z.object({ email });

export const profileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(5, 'اكتب الاسم بالكامل')
      .refine((value) => value.split(/\s+/).length >= 3, 'اكتب الاسم ثلاثياً على الأقل'),
    phone: egyptianPhone,
    parentPhone: parentEgyptianPhone,
    grade: z.enum(GRADE_VALUES, { errorMap: () => ({ message: 'اختر الصف الدراسي' }) }),
    governorate: z.string().min(1, 'اختر المحافظة'),
  })
  .refine((data) => data.phone.replace(/\D/g, '') !== data.parentPhone.replace(/\D/g, ''), {
    path: ['parentPhone'],
    message: 'رقم ولي الأمر يجب أن يختلف عن رقم الطالب',
  });

export type ProfileValues = z.infer<typeof profileSchema>;

// الدليل الوحيد على التحويل هو صورة الإيصال — لا نطلب رقم المُحوِّل ولا رقم العملية
export const checkoutSchema = z.object({
  method: z.enum(['vodafone_cash', 'instapay'], { errorMap: () => ({ message: 'اختر طريقة التحويل' }) }),
});

export type CheckoutValues = z.infer<typeof checkoutSchema>;

export const attendanceCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    // 6 حروف/أرقام على الأقل — الكود الحالي 8 مواضع، والحد الأدنى يترك مجالاً للأكواد القديمة
    .regex(/^[A-Z0-9]{6,12}$/, 'كود الحضور مكوّن من 6 حروف أو أرقام على الأقل'),
});

/* ───────────────────────────── نماذج الأدمن ───────────────────────────── */

/**
 * إضافة كورس: المطلوب فقط العنوان والصف والسعر — والباقي اختياري.
 * صورة الغلاف تُرفع من الجهاز وتُصغَّر في المتصفح (بدون Firebase Storage)، ورابط يوتيوب اختياري يضيف أول محاضرة تلقائياً.
 */
export const courseSchema = z.object({
  title: z.string().trim().min(5, 'عنوان الكورس مطلوب (5 أحرف على الأقل)').max(120, 'العنوان طويل جداً'),
  subtitle: z.string().trim().max(160, 'العنوان الفرعي طويل جداً'),
  description: z.string().trim().max(4000, 'الوصف طويل جداً'),
  grade: z.enum(COURSE_GRADE_VALUES, { errorMap: () => ({ message: 'اختر الصف الدراسي' }) }),
  price: z.coerce.number({ invalid_type_error: 'أدخل سعراً صحيحاً' }).min(0, 'السعر لا يمكن أن يكون سالباً').max(100000, 'السعر كبير جداً'),
  imageUrl: z
    .string()
    .trim()
    .refine((value) => value === '' || isImageUrl(value), 'الصورة غير صالحة. اختر صورة من الجهاز (JPG أو PNG أو WEBP).'),
  subscriptionType: z.enum(['monthly', 'term', 'year'], { errorMap: () => ({ message: 'اختر نوع الاشتراك' }) }),
  durationMonths: z.coerce.number({ invalid_type_error: 'أدخل عدد الشهور' }).int('أدخل عدداً صحيحاً').min(1, 'شهر واحد على الأقل').max(24, '24 شهراً كحد أقصى'),
  features: z.array(z.string().trim().min(1, 'لا تترك ميزة فارغة')).max(20, '20 ميزة كحد أقصى'),
  published: z.boolean(),
  order: z.coerce.number({ invalid_type_error: 'أدخل ترتيباً صحيحاً' }).int('أدخل عدداً صحيحاً').min(0, 'الترتيب لا يمكن أن يكون سالباً'),
  // المحاضرة الأولى (اختيارية) — تُضاف فقط عند إنشاء كورس جديد
  firstLectureTitle: z.string().trim().max(120, 'عنوان المحاضرة طويل جداً'),
  firstLectureVideo: z
    .string()
    .trim()
    .refine((value) => value === '' || extractYouTubeId(value) !== null, 'رابط أو معرّف فيديو يوتيوب غير صحيح'),
});

export type CourseValues = z.infer<typeof courseSchema>;

export const sectionSchema = z.object({
  title: z.string().trim().min(3, 'عنوان القسم مطلوب'),
  description: z.string().trim().max(300, 'الوصف طويل جداً'),
});

export type SectionValues = z.infer<typeof sectionSchema>;

export const lectureSchema = z.object({
  title: z.string().trim().min(3, 'عنوان المحاضرة مطلوب'),
  description: z.string().trim().max(2000, 'الوصف طويل جداً'),
  sectionId: z.string().min(1, 'اختر القسم'),
  durationMinutes: z.coerce.number({ invalid_type_error: 'أدخل مدة صحيحة' }).int('أدخل عدداً صحيحاً').min(0, 'المدة لا يمكن أن تكون سالبة').max(600, 'المدة كبيرة جداً'),
  isPreview: z.boolean(),
  videoId: z.string().trim().min(1, 'الصق رابط أو معرّف فيديو يوتيوب'),
});

export type LectureValues = z.infer<typeof lectureSchema>;

export const examSchema = z.object({
  courseId: z.string().min(1, 'اختر الكورس'),
  lectureId: z.string().min(1, 'اختر المحاضرة'),
  title: z.string().trim().min(5, 'عنوان الامتحان مطلوب'),
  description: z.string().trim().max(500, 'الوصف طويل جداً'),
  durationMinutes: z.coerce.number({ invalid_type_error: 'أدخل مدة صحيحة' }).int('أدخل عدداً صحيحاً').min(1, 'دقيقة واحدة على الأقل').max(180, '3 ساعات كحد أقصى'),
  attemptsAllowed: z.coerce.number({ invalid_type_error: 'أدخل عدداً صحيحاً' }).int('أدخل عدداً صحيحاً').min(1, 'محاولة واحدة على الأقل').max(10, '10 محاولات كحد أقصى'),
  minWatchPercent: z.coerce.number({ invalid_type_error: 'أدخل نسبة صحيحة' }).int('أدخل عدداً صحيحاً').min(0, '0% على الأقل').max(100, '100% كحد أقصى'),
  passPercent: z.coerce.number({ invalid_type_error: 'أدخل نسبة صحيحة' }).int('أدخل عدداً صحيحاً').min(1, '1% على الأقل').max(100, '100% كحد أقصى'),
  revealMode: z.enum(['after_first', 'after_last'], { errorMap: () => ({ message: 'اختر وقت إظهار الإجابات' }) }),
  published: z.boolean(),
});

export type ExamValues = z.infer<typeof examSchema>;

export const questionSchema = z
  .object({
    // السؤال نص و/أو صورة — واحد منهم على الأقل (ملف الصورة يتفحص في الفورم نفسه)
    text: z.string().trim().max(1000, 'نص السؤال طويل جداً'),
    imageUrl: z.string().optional(),
    type: z.enum(['mcq', 'true_false'], { errorMap: () => ({ message: 'اختر نوع السؤال' }) }),
    options: z.array(z.string().trim().min(1, 'لا تترك خياراً فارغاً')),
    correctIndex: z.coerce.number({ invalid_type_error: 'حدد الإجابة الصحيحة' }).int().min(0, 'حدد الإجابة الصحيحة'),
    explanation: z.string().trim().max(600, 'الشرح طويل جداً'),
    marks: z.coerce.number({ invalid_type_error: 'أدخل درجة صحيحة' }).int('أدخل عدداً صحيحاً').min(1, 'درجة واحدة على الأقل').max(20, '20 درجة كحد أقصى'),
  })
  .refine((data) => data.text.trim().length > 0 || Boolean(data.imageUrl), {
    path: ['text'],
    message: 'اكتب نص السؤال أو ارفع صورة له',
  })
  .refine((data) => data.correctIndex < data.options.length, {
    path: ['correctIndex'],
    message: 'حدد الإجابة الصحيحة',
  });

export type QuestionValues = z.infer<typeof questionSchema>;

export const groupSchema = z.object({
  name: z.string().trim().min(3, 'اسم المجموعة مطلوب'),
  grade: z.enum(GRADE_VALUES, { errorMap: () => ({ message: 'اختر الصف الدراسي' }) }),
  schedule: z.string().trim().min(3, 'اكتب موعد المجموعة'),
  description: z.string().trim().max(300, 'الوصف طويل جداً'),
  active: z.boolean(),
});

export type GroupValues = z.infer<typeof groupSchema>;

export const sessionSchema = z.object({
  title: z.string().trim().min(3, 'عنوان الحصة مطلوب'),
  date: z.string().min(1, 'اختر تاريخ الحصة'),
});

export const rejectReasonSchema = z.object({
  reason: z.string().trim().min(5, 'اكتب سبب الرفض (5 أحرف على الأقل)').max(300, 'السبب طويل جداً'),
});

export const settingsSchema = z.object({
  platformName: z.string().trim().min(2, 'اسم المنصة مطلوب'),
  teacherName: z.string().trim().min(3, 'اسم المستر مطلوب'),
  teacherTitle: z.string().trim().min(3, 'المسمّى الوظيفي مطلوب'),
  subject: z.string().trim().min(2, 'المادة مطلوبة'),
  heroBadge: z.string().trim().min(3, 'الشارة مطلوبة'),
  heroTitle: z.string().trim().min(10, 'العنوان الرئيسي مطلوب'),
  heroSubtitle: z.string().trim().min(20, 'الوصف المختصر مطلوب'),
  heroImageUrl: z
    .string()
    .trim()
    .refine((value) => value === '' || isImageUrl(value), 'الصورة غير صالحة. اختر صورة من الجهاز (JPG أو PNG أو WEBP) أو اتركها فارغة.'),
  aboutTitle: z.string().trim().min(3, 'عنوان النبذة مطلوب'),
  bio: z.string().trim().min(30, 'اكتب نبذة عن المستر'),
  // بيانات التواصل والدفع اختيارية: فارغة = لا تظهر للزوار/الطلاب
  phone: z
    .string()
    .trim()
    .refine((value) => value === '' || isValidEgyptianPhone(value), 'أدخل رقم موبايل مصري صحيح أو اتركه فارغاً'),
  whatsapp: z
    .string()
    .trim()
    .refine(
      (value) => value === '' || isValidEgyptianPhone(value),
      'أدخل رقم واتساب مصري صحيح (01012345678 أو 201012345678) أو اتركه فارغاً',
    ),
  facebook: z.string().trim().url('أدخل رابطاً صحيحاً').or(z.literal('')),
  youtube: z.string().trim().url('أدخل رابطاً صحيحاً').or(z.literal('')),
  telegram: z.string().trim().url('أدخل رابطاً صحيحاً').or(z.literal('')),
  instagram: z.string().trim().url('أدخل رابطاً صحيحاً').or(z.literal('')),
  tiktok: z.string().trim().url('أدخل رابطاً صحيحاً').or(z.literal('')),
  vodafoneCashNumber: z
    .string()
    .trim()
    .refine((value) => value === '' || isValidEgyptianPhone(value), 'أدخل رقم فودافون كاش صحيح أو اتركه فارغاً'),
  instapayAddress: z
    .string()
    .trim()
    .refine((value) => value === '' || value.length >= 3, 'أدخل عنوان إنستاباي أو اتركه فارغاً'),
  paymentNotes: z.string().trim().min(10, 'اكتب ملاحظة للطالب'),
  announcement: z.string().trim().max(200, 'الإعلان طويل جداً'),
  students: z.coerce.number().int().min(0, 'أدخل رقماً صحيحاً'),
  years: z.coerce.number().int().min(0, 'أدخل رقماً صحيحاً').max(80),
  successRate: z.coerce.number().int().min(0).max(100, 'النسبة بين 0 و 100'),
  lectures: z.coerce.number().int().min(0),
  bioHighlights: z.array(z.string().trim().min(1, 'لا تترك السطر فارغاً')).min(1, 'أضف ميزة واحدة على الأقل'),
});

export type SettingsValues = z.infer<typeof settingsSchema>;

/**
 * رسالة خطأ حقل مصفوفة.
 * مع zodResolver تظهر أخطاء المستوى الأعلى للمصفوفة تحت `root`، وأخطاء العناصر تحت الفهرس الرقمي،
 * لذلك لا يكفي قراءة `error.message` وحدها.
 */
export function arrayFieldError(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const candidate = error as { message?: unknown; root?: { message?: unknown } };
  if (typeof candidate.root?.message === 'string') return candidate.root.message;
  if (typeof candidate.message === 'string') return candidate.message;
  for (const value of Object.values(error as Record<string, unknown>)) {
    if (value && typeof value === 'object') {
      const message = (value as { message?: unknown }).message;
      if (typeof message === 'string') return message;
    }
  }
  return undefined;
}

/**
 * صورة صالحة: صورة مرفوعة من الجهاز (data URL بصيغة base64)، أو رابط http(s)، أو صورة داخل الموقع (/images/...).
 */
export function isImageUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/images/')) return true;
  if (isImageDataUrl(trimmed)) return true;
  try {
    const url = new URL(trimmed);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

/** رابط ملف يفتحه الطالب في تبويب جديد (PDF أو صورة) — روابط http(s) فقط */
export function isFileUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!isImageUrl(trimmed)) return false;
  return !trimmed.startsWith('/images/') && !isImageDataUrl(trimmed);
}
