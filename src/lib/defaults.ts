import type { PaymentSettings, SiteSettings } from '@/types/models';

/**
 * القيم الافتراضية للمنصة. تُستخدم قبل أن يضبطها المستر من لوحة التحكم.
 * عدّلها من: لوحة الأدمن ← الإعدادات.
 *
 * ملاحظة: لا توجد هنا أرقام أو آراء طلاب افتراضية — الإحصائيات وآراء الطلاب وأرقام
 * التواصل وروابط السوشيال تبقى فارغة حتى يضبطها المستر، ولا يظهر في الصفحة الرئيسية
 * إلا ما يضبطه فعلاً.
 */
export const DEFAULT_SETTINGS: SiteSettings = {
  platformName: 'الشامي',
  teacherName: 'مستر رامي الشامي',
  teacherTitle: 'مدرّس اللغة الإنجليزية للابتدائي والإعدادي',
  subject: 'اللغة الإنجليزية',
  heroBadge: 'منصة الشامي لتعليم اللغة الإنجليزية',
  heroTitle: 'الإنجليزية ببساطة.. مع مستر رامي الشامي',
  heroSubtitle:
    'محاضرات مسجّلة بجودة عالية، امتحانات إلكترونية تتصحّح تلقائياً، ومتابعة مستمرة لتقدّمك — كل ده في مكان واحد.',
  // صورة المستر: رابط مباشر يضعه المستر من الإعدادات — فارغة تعني بطاقة بالاسم فقط
  heroImageUrl: '',
  aboutTitle: 'عن مستر رامي الشامي',
  bio: 'مدرّس اللغة الإنجليزية للابتدائي والإعدادي. أؤمن أن اللغة ليست حفظاً للقواعد بل فهماً وتطبيقاً؛ لذلك صممت منصة الشامي لتجمع بين الشرح المبسّط، التدريب المستمر، والمتابعة الدقيقة لكل طالب في القواعد والمفردات والقراءة والكتابة.',
  bioHighlights: [
    'شرح مبسّط للقواعد مع أمثلة من الحياة اليومية',
    'مفردات وتراكيب لكل وحدة مع النطق الصحيح',
    'تدريب على القراءة والكتابة وأسئلة النظام الجديد',
    'امتحان إلكتروني بعد كل محاضرة تظهر نتيجته فور التصحيح',
  ],
  // الإحصائيات تُعرض فقط إذا كانت أكبر من صفر (يضبطها المستر من الإعدادات)
  stats: {
    students: 0,
    years: 0,
    successRate: 0,
    lectures: 0,
  },
  // بيانات التواصل وروابط السوشيال فارغة حتى يضبطها المستر من الإعدادات
  phone: '',
  whatsapp: '',
  facebook: '',
  instagram: '',
  tiktok: '',
  youtube: '',
  telegram: '',
  announcement: 'مرحباً بك في منصة الشامي لتعليم اللغة الإنجليزية — سجّل حسابك وابدأ المذاكرة',
  testimonials: [],
  faqs: [
    {
      id: 'f1',
      question: 'هل الكورسات تغطي القواعد والمفردات والقراءة والكتابة؟',
      answer:
        'نعم، كل كورس مقسّم إلى وحدات تغطي القواعد (Grammar) والمفردات (Vocabulary) والقراءة (Reading) والكتابة (Writing)، مع تدريبات وامتحان إلكتروني بعد كل محاضرة.',
    },
    {
      id: 'f2',
      question: 'مستواي في الإنجليزي ضعيف، هل أبدأ من الصفر؟',
      answer:
        'ابدأ من أول محاضرة ولا تتخطَّ أي تدريب. الشرح يتدرّج من الأساسيات إلى أسئلة النظام الجديد، وتجد بعد كل محاضرة أمثلة وتدريبات محلولة تبني مستواك خطوة بخطوة.',
    },
    {
      id: 'f3',
      question: 'إزاي أشترك في الكورس؟',
      answer:
        'اختر الكورس المناسب لصفك، ثم حوّل قيمة الاشتراك بفودافون كاش أو إنستاباي على الرقم الموضّح في صفحة الدفع، وارفع صورة الإيصال. بعد المراجعة يتم تفعيل الكورس فوراً.',
    },
    {
      id: 'f4',
      question: 'هل أقدر أشاهد المحاضرات من الموبايل؟',
      answer:
        'نعم، المنصة مصمّمة للموبايل أولاً وتعمل على التابلت والكمبيوتر بنفس الكفاءة، ويمكنك إضافتها لشاشة موبايلك الرئيسية كتطبيق.',
    },
    {
      id: 'f5',
      question: 'هل المحاضرات مسجّلة أم لايف؟',
      answer:
        'المحاضرات مسجّلة وتُرفع بجودة عالية، فيمكنك مشاهدتها في أي وقت يناسبك وإعادة المشاهدة بلا حدود طوال مدة اشتراكك.',
    },
    {
      id: 'f6',
      question: 'ماذا لو انقطع الإنترنت أثناء مشاهدة المحاضرة؟',
      answer:
        'المنصة تحفظ موضع المشاهدة تلقائياً كل بضع ثوانٍ، وعند عودتك تسألك إن كنت تريد المتابعة من نفس الثانية التي توقفت عندها.',
    },
    {
      id: 'f7',
      question: 'كيف تعمل الامتحانات؟',
      answer:
        'بعد مشاهدة نسبة محددة من المحاضرة يفتح لك امتحان إلكتروني بمؤقت زمني. التصحيح تلقائي: بمجرد ما المستر يفتح لوحة التحكم بتتصحّح محاولتك في ثواني وتظهر درجتك ومستواك في الامتحان.',
    },
    {
      id: 'f8',
      question: 'هل يمكنني فتح حسابي من أكثر من جهاز؟',
      answer:
        'حفاظاً على حقك وحق زملائك، يعمل الحساب على جهاز واحد فقط. عند الدخول من جهاز جديد يتم تسجيل خروج الجهاز القديم تلقائياً.',
    },
  ],
};

/**
 * بيانات الدفع الافتراضية — فارغة حتى يضبطها المستر من لوحة الأدمن ← الإعدادات.
 * إذا بقيت فارغة تظهر للطالب رسالة "بيانات التحويل غير متاحة" بدل أي رقم وهمي.
 */
export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  vodafoneCashNumber: '',
  instapayAddress: '',
  paymentNotes:
    'بعد إتمام التحويل ارفع صورة الإيصال، وسيتم مراجعة الطلب وتفعيل الكورس في أسرع وقت.',
};

/* ───────────────────────────── ترقية الإعدادات القديمة ───────────────────────────── */

/**
 * القيم الافتراضية القديمة (قبل تحويل المنصة إلى اللغة الإنجليزية وإزالة الأرقام الوهمية).
 * لو حُفظت في مستند `settings/site` داخل Firestore — لأن المستر ضغط "حفظ" دون تعديلها —
 * تُستبدل هنا بالقيم الجديدة حتى لا تبقى أرقام أو آراء مخترعة أو نصوص فيزياء على الموقع.
 * المستر يستطيع بعد ذلك كتابة أرقامه وآرائه الحقيقية من لوحة الأدمن ← الإعدادات.
 */
const LEGACY_DEFAULTS = {
  teacherTitle: 'مدرّس الفيزياء للثانوية العامة',
  subject: 'الفيزياء',
  heroTitle: 'الفيزياء ببساطة.. مع مستر رامي الشامي',
  bio: 'مدرّس الفيزياء للثانوية العامة بخبرة تتجاوز 12 عاماً في تدريس آلاف الطلاب داخل السنتر وأونلاين. أؤمن أن الفيزياء ليست حفظاً بل فهماً وتطبيقاً؛ لذلك صممت منصة الشامي لتجمع بين الشرح المبسّط، التدريب المستمر، والمتابعة الدقيقة لكل طالب.',
  // النصوص الافتراضية القديمة للشّارة وعنوان «عن المستر» — كانت مكتوبة بالفيزياء
  heroBadge: 'منصة الشامي لتعليم الفيزياء',
  aboutTitle: 'عن مستر رامي الشامي — الفيزياء',
  stats: { students: 2500, successRate: 98, lectures: 480 },
  phone: '01000000000',
  whatsapp: '201000000000',
  facebook: 'https://www.facebook.com',
  youtube: 'https://www.youtube.com',
  telegram: 'https://t.me',
  testimonials: [
    { id: 't1', text: 'أول مرة أفهم الفيزياء بالطريقة دي. الامتحانات بعد كل محاضرة خلّتني ألتزم وأعرف مستوايا أول بأول.' },
    { id: 't2', text: 'المنصة سهلة جداً على الموبايل، والمحاضرات مرتبة كويس. نظام النقاط خلّى المذاكرة منافسة ممتعة.' },
    { id: 't3', text: 'جبت 99% في الفيزياء آخر العام. المتابعة المستمرة وحل الامتحانات كانت سبب كبير في التفوق.' },
    { id: 't4', text: 'حتى لما بكون في السنتر بكمّل من المنصة في البيت. تقدّم كل محاضرة محفوظ وبكمّل من نفس الثانية.' },
  ],
} as const;

const PHYSICS_FIELDS = ['teacherTitle', 'subject', 'heroTitle', 'bio', 'heroBadge', 'aboutTitle'] as const;

function toEnglish(value: string): string {
  return value.replace(/الفيزياء/g, 'اللغة الإنجليزية').replace(/فيزياء/g, 'لغة إنجليزية');
}

/**
 * يحذف من نص واحد بقايا «رقم العملية» و«مجموعات السنتر» مع إصلاح علامات الترقيم
 * حتى لا يبقى «و» معلّقة ولا مسافة مزدوجة ولا فاصلة قبل النقطة.
 * النصّ الافتراضي القديم يُستبدل بالقيمة الجديدة، وأي نص آخر يُنظَّف بالمقصّ فقط.
 */
function stripStaleCopy(value: string, fallback: string): string {
  if (value === fallback) return value;
  let text = value;
  if (text.includes('مجموعات سنتر')) {
    const cut = text.replace(/،?\s*ومجموعات سنتر وأونلاين/g, '').replace(/،?\s*ومجموعات سنتر/g, '');
    text = cut.includes('مجموعات سنتر') ? fallback : cut;
  }
  text = text
    .replace(/،?\s*ورقم العملية/g, '')
    .replace(/\s*،\s*،/g, '،')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([،.])/g, '$1')
    .trim();
  return text;
}

/** يطبّق التنظيف على حقول الصفحة الرئيسية والأسئلة الشائعة */
function stripStaleSettings(settings: SiteSettings): SiteSettings {
  const next: SiteSettings = { ...settings };
  if (typeof next.heroSubtitle === 'string') {
    next.heroSubtitle = stripStaleCopy(next.heroSubtitle, DEFAULT_SETTINGS.heroSubtitle);
  }
  next.faqs = next.faqs.map((item) =>
    item.id === 'f3' && typeof item.answer === 'string'
      ? { ...item, answer: stripStaleCopy(item.answer, DEFAULT_SETTINGS.faqs[2].answer) }
      : item,
  );
  return next;
}

/** ملاحظة صفحة الدفع — نفس التنظيف لمستند settings/payment */
export function migrateLegacyPaymentSettings(settings: PaymentSettings): PaymentSettings {
  return {
    ...settings,
    paymentNotes:
      typeof settings.paymentNotes === 'string'
        ? stripStaleCopy(settings.paymentNotes, DEFAULT_PAYMENT_SETTINGS.paymentNotes)
        : settings.paymentNotes,
  };
}

/** يحوّل الإعدادات المحفوظة القديمة إلى القيم الجديدة (يُستدعى عند كل قراءة للإعدادات) */
export function migrateLegacySettings(settings: SiteSettings): SiteSettings {
  const next: SiteSettings = { ...settings };

  // نصوص الفيزياء → اللغة الإنجليزية
  for (const key of PHYSICS_FIELDS) {
    const value = next[key];
    if (typeof value !== 'string' || !value.includes('فيزياء')) continue;
    next[key] = value === LEGACY_DEFAULTS[key] ? DEFAULT_SETTINGS[key] : toEnglish(value);
  }

  // أرقام إحصائية وهمية كانت افتراضية → 0 (لا تُعرض)
  const stats = { ...next.stats };
  if (stats.students === LEGACY_DEFAULTS.stats.students) stats.students = 0;
  if (stats.successRate === LEGACY_DEFAULTS.stats.successRate) stats.successRate = 0;
  if (stats.lectures === LEGACY_DEFAULTS.stats.lectures) stats.lectures = 0;
  next.stats = stats;

  // آراء الطلاب المخترعة → تُحذف (إلا إذا عدّل المستر نصها)
  next.testimonials = next.testimonials.filter(
    (item) => !LEGACY_DEFAULTS.testimonials.some((legacy) => legacy.id === item.id && legacy.text === item.text),
  );

  // صورة المستر المولّدة سابقاً لم تعد موجودة في الموقع — يُفرَّغ الرابط القديم حتى يضع المستر رابط صورته
  if (typeof next.heroImageUrl === 'string' && next.heroImageUrl.includes('teacher.webp')) next.heroImageUrl = '';

  // أرقام وروابط تواصل وهمية كانت افتراضية → فارغة
  if (next.phone === LEGACY_DEFAULTS.phone) next.phone = '';
  if (next.whatsapp === LEGACY_DEFAULTS.whatsapp) next.whatsapp = '';
  if (next.facebook === LEGACY_DEFAULTS.facebook) next.facebook = '';
  if (next.youtube === LEGACY_DEFAULTS.youtube) next.youtube = '';
  if (next.telegram === LEGACY_DEFAULTS.telegram) next.telegram = '';

  // بقايا «مجموعات السنتر» و«رقم العملية» المحفوظة قبل التحديث
  return stripStaleSettings(next);
}
