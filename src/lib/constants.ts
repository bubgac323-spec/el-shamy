import type {
  CourseGrade,
  Grade,
  PaymentMethod,
  PaymentStatus,
  SubscriptionStatus,
  SubscriptionType,
  UserRole,
} from '@/types/models';

export const PLATFORM_NAME = 'الشامي';

export const GRADES: Array<{ value: Grade; label: string; short: string }> = [
  { value: 'first', label: 'الصف الأول الثانوي', short: 'أولى ثانوي' },
  { value: 'second', label: 'الصف الثاني الثانوي', short: 'تانية ثانوي' },
  { value: 'third', label: 'الصف الثالث الثانوي', short: 'تالتة ثانوي' },
];

export const GRADE_LABEL: Record<CourseGrade, string> = {
  first: 'الصف الأول الثانوي',
  second: 'الصف الثاني الثانوي',
  third: 'الصف الثالث الثانوي',
  all: 'كل الصفوف',
};

export const GRADE_SHORT_LABEL: Record<CourseGrade, string> = {
  first: 'أولى ثانوي',
  second: 'تانية ثانوي',
  third: 'تالتة ثانوي',
  all: 'كل الصفوف',
};

export const GOVERNORATES = [
  'القاهرة',
  'الجيزة',
  'الإسكندرية',
  'الدقهلية',
  'الشرقية',
  'المنوفية',
  'القليوبية',
  'البحيرة',
  'الغربية',
  'بورسعيد',
  'دمياط',
  'الإسماعيلية',
  'السويس',
  'كفر الشيخ',
  'الفيوم',
  'بني سويف',
  'المنيا',
  'أسيوط',
  'سوهاج',
  'قنا',
  'الأقصر',
  'أسوان',
  'البحر الأحمر',
  'الوادي الجديد',
  'مطروح',
  'شمال سيناء',
  'جنوب سيناء',
] as const;

export const SUBSCRIPTION_LABEL: Record<SubscriptionType, string> = {
  monthly: 'اشتراك شهري متجدد',
  term: 'حتى نهاية الترم',
  year: 'حتى نهاية العام الدراسي',
};

export const SUBSCRIPTION_STATUS_LABEL: Record<SubscriptionStatus, string> = {
  active: 'نشط',
  expired: 'منتهي',
  cancelled: 'ملغى',
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  vodafone_cash: 'فودافون كاش',
  instapay: 'إنستاباي',
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pending: 'قيد المراجعة',
  approved: 'مقبول',
  rejected: 'مرفوض',
};

export const ROLE_LABEL: Record<UserRole, string> = {
  student: 'طالب',
  admin: 'مشرف',
};

/** مدة السماح (بالدقائق) لتسليم الامتحان بعد انتهاء المؤقت بسبب انقطاع الشبكة */
export const EXAM_SUBMIT_GRACE_MINUTES = 10;
/** نسبة المشاهدة التي تُحتسب عندها المحاضرة مكتملة */
export const LECTURE_COMPLETE_PERCENT = 90;
export const PROGRESS_SAVE_INTERVAL_SECONDS = 10;
/** أقصى وقت مشاهدة في أول حفظ لتقدّم المحاضرة (مطابق لقاعدة Firestore) */
export const FIRST_SAVE_MAX_SECONDS = 10 * 60;
export const WATERMARK_MIN_SECONDS = 20;
export const WATERMARK_MAX_SECONDS = 30;

/** أقصى حجم لصورة الإيصال قبل الضغط */
export const MAX_RECEIPT_BYTES = 3 * 1024 * 1024;
/** أقصى طول لـ data URL الإيصال بعد الضغط (حدّ مستند Firestore 1 ميجابايت) */
export const MAX_RECEIPT_DATA_URL_CHARS = 450_000;

export const PAGE_SIZE = 12;
export const ADMIN_PAGE_SIZE = 10;

/** صورة غلاف افتراضية للكورسات التي لم يحدد لها الأدمن رابط صورة */
export const COURSE_IMAGE_FALLBACK = '/images/course-placeholder.svg';

/**
 * نطاقات البريد المسموح لها بتفعيل حساب المشرف الأول من صفحة `/setup`.
 * اتركها فارغة للسماح لأي حساب، أو اكتب نطاق بريدك — مثال: ['sheefo.com'].
 */
export const ADMIN_BOOTSTRAP_DOMAINS: string[] = [];

/** مفاتيح التخزين المحلي */
export const STORAGE_KEYS = {
  deviceId: 'el-shamy:device-id',
  theme: 'el-shamy:theme',
  demoBannerDismissed: 'el-shamy:demo-banner-dismissed',
  cachePrefix: 'el-shamy:cache:',
} as const;
