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

/** رقم المنصة اللي الطالب بيبعت عليه رسالة تأكيد الرقم على واتساب */
export const VERIFY_WHATSAPP_NUMBER = '201012019938';

export const GRADES: Array<{ value: Grade; label: string; short: string }> = [
  { value: 'p1', label: 'الصف الأول الابتدائي', short: 'أولى ابتدائي' },
  { value: 'p2', label: 'الصف الثاني الابتدائي', short: 'تانية ابتدائي' },
  { value: 'p3', label: 'الصف الثالث الابتدائي', short: 'تالتة ابتدائي' },
  { value: 'p4', label: 'الصف الرابع الابتدائي', short: 'رابعة ابتدائي' },
  { value: 'p5', label: 'الصف الخامس الابتدائي', short: 'خامسة ابتدائي' },
  { value: 'p6', label: 'الصف السادس الابتدائي', short: 'سادسة ابتدائي' },
  { value: 'prep1', label: 'الصف الأول الإعدادي', short: 'أولى إعدادي' },
  { value: 'prep2', label: 'الصف الثاني الإعدادي', short: 'تانية إعدادي' },
  { value: 'prep3', label: 'الصف الثالث الإعدادي', short: 'تالتة إعدادي' },
];

/** الصفوف الثانوية القديمة: موجودة في الداتا القديمة، بتتقرأ بس ومش بتتعرض في الاختيارات */
const LEGACY_GRADES: Array<{ value: CourseGrade; label: string; short: string }> = [
  { value: 'first', label: 'الصف الأول الثانوي', short: 'أولى ثانوي' },
  { value: 'second', label: 'الصف الثاني الثانوي', short: 'تانية ثانوي' },
  { value: 'third', label: 'الصف الثالث الثانوي', short: 'تالتة ثانوي' },
];

/** مصدر واحد لكل أسماء الصفوف: التسعة + القديمة + "كل الصفوف" */
const GRADE_META: Array<{ value: CourseGrade; label: string; short: string }> = [
  ...GRADES,
  ...LEGACY_GRADES,
  { value: 'all', label: 'كل الصفوف', short: 'كل الصفوف' },
];

/** القيم اللي بتتقبل في الفورمات: الصفوف التسعة + الثلاثة القديمة (ثانوي) */
export const GRADE_VALUES: Grade[] = GRADE_META.filter((item) => item.value !== 'all').map(
  (item) => item.value as Grade,
);

/** الاسم الكامل، زي "الصف الأول الابتدائي" */
export const GRADE_LABEL: Record<CourseGrade, string> = Object.fromEntries(
  GRADE_META.map((item) => [item.value, item.label]),
) as Record<CourseGrade, string>;

/** الاسم المختصر، زي "أولى ابتدائي" */
export const GRADE_SHORT_LABEL: Record<CourseGrade, string> = Object.fromEntries(
  GRADE_META.map((item) => [item.value, item.short]),
) as Record<CourseGrade, string>;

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
  monthly: 'اشتراك شهري',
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
/**
 * الحفظ على السيرفر بقى بالمراحل: كل 10% من مدة المحاضرة، بدل كل 10 ثوانٍ.
 * الموضع الدقيق للمشاهدة يتحفظ على جهاز الطالب نفسه.
 */
export const WATCH_SAVE_PERCENT_STEP = 10;
/** أقصى وقت مشاهدة في أول حفظ لتقدّم المحاضرة (مطابق لقاعدة Firestore) */
export const FIRST_SAVE_MAX_SECONDS = 10 * 60;
export const WATERMARK_MIN_SECONDS = 20;
export const WATERMARK_MAX_SECONDS = 30;

/** أقصى حجم لصورة الإيصال قبل الضغط */
export const MAX_RECEIPT_BYTES = 3 * 1024 * 1024;
/** أقصى طول لـ data URL الإيصال بعد الضغط (حدّ مستند Firestore 1 ميجابايت) */
export const MAX_RECEIPT_DATA_URL_CHARS = 450_000;
/** أقصى عدد طلبات دفع قيد المراجعة للطالب الواحد (حماية من إغراق لوحة المراجعة) */
export const MAX_PENDING_PAYMENT_REQUESTS = 5;

export const PAGE_SIZE = 12;
export const ADMIN_PAGE_SIZE = 10;

/** صورة غلاف افتراضية للكورسات التي لم يحدد لها الأدمن رابط صورة */
export const COURSE_IMAGE_FALLBACK = '/images/course-placeholder.svg';

/**
 * نطاقات البريد المسموح لها بتفعيل حساب المشرف الأول من صفحة `/setup`.
 * اتركها فارغة للسماح لأي حساب، أو اكتب نطاق بريدك — مثال: ['sheefo.com'].
 */
export const ADMIN_BOOTSTRAP_DOMAINS: string[] = [];

/* ───────────────────────────── مشغل الفيديو المخصّص ───────────────────────────── */

/** مهلة إخفاء أزرار المشغل بعد آخر حركة للمستخدم */
export const PLAYER_CONTROLS_HIDE_MS = 3000;
/** مقدار التقديم والتأخير (بأزرار المشغل وبأسهم الكيبورد) بالثواني */
export const PLAYER_SEEK_SECONDS = 10;
/** سرعات التشغيل المتاحة في المشغل */
export const PLAYER_SPEEDS: readonly number[] = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

/* ───────────────────────────── رفع الصور من الجهاز ───────────────────────────── */

/** أقصى عرض للصورة بعد التصغير في المتصفح (بالبكسل) */
export const MAX_IMAGE_WIDTH = 800;
/** جودة JPEG بعد التصغير */
export const IMAGE_JPEG_QUALITY = 0.8;
/** أقصى حجم لملف الصورة قبل التصغير */
export const MAX_IMAGE_FILE_BYTES = 12 * 1024 * 1024;
/** أقصى طول لـ data URL الصورة (base64) — يترك مساحة لبقية حقول المستند */
export const MAX_IMAGE_DATA_URL_CHARS = 700_000;
/**
 * أقصى طول لصورة السؤال (data URL) — أصغر بكتير من صور الكورسات لأن كل أسئلة
 * الامتحان بتتحمّل مرة واحدة على صفحة الامتحان. ~250 ألف حرف ≈ 180 كيلوبايت.
 */
export const MAX_QUESTION_IMAGE_CHARS = 250_000;
/** أقصى حجم آمن لمستند Firestore (الحد الحقيقي 1 MiB = 1,048,576 بايت) */
export const MAX_DOCUMENT_BYTES = 900_000;
/** أنواع الصور المقبولة */
export const ALLOWED_IMAGE_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];

/** أبجدية أكواد التفعيل — نفس حروف كود الحضور بالظبط (بلا O و0 وI و1 وL) */
export const ACTIVATION_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** طول كود التفعيل — 12 موضعاً (احتمال تخمين أقل من 1 من 10^18) */
export const ACTIVATION_CODE_LENGTH = 12;
/** أقصى مدة يفتحها الكود — سنتان */
export const ACTIVATION_CODE_MAX_DAYS = 730;
/** أقصى عدد أكواد تُولَّد في دفعة واحدة */
export const ACTIVATION_CODES_MAX_BATCH = 50;
/** المدد الجاهزة في نموذج التوليد (بالأيام) */
export const ACTIVATION_CODE_DURATIONS = [30, 60, 90, 120, 180, 365];

/** مفاتيح التخزين المحلي */
export const STORAGE_KEYS = {
  deviceId: 'el-shamy:device-id',
  theme: 'el-shamy:theme',
  demoBannerDismissed: 'el-shamy:demo-banner-dismissed',
  cachePrefix: 'el-shamy:cache:',
  playerVolume: 'el-shamy:player-volume',
  playerMuted: 'el-shamy:player-muted',
  playerSpeed: 'el-shamy:player-speed',
  playerRotateTip: 'el-shamy:player-rotate-tip',
  playerHighQuality: 'el-shamy:player-high-quality',
  watchPrefix: 'el-shamy:watch:',
  watchLast: 'el-shamy:watch-last:',
} as const;
