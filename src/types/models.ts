import type { Timestamp } from '@/lib/db/types';
import type { ReviewItem } from '@shared/examGrading';

export type { ReviewItem };

/* ───────────────────────────── الحسابات ───────────────────────────── */

export type UserRole = 'student' | 'admin';
/**
 * الصفوف الدراسية: ستة صفوف ابتدائي وثلاثة إعدادي.
 * القيم القديمة first/second/third (ثانوي) باقية في النوع للقراءة فقط،
 * عشان بيانات الطلاب والكورسات المسجّلة قبل التغيير تفضل تتعرض صح.
 */
export type Grade =
  | 'p1'
  | 'p2'
  | 'p3'
  | 'p4'
  | 'p5'
  | 'p6'
  | 'prep1'
  | 'prep2'
  | 'prep3'
  | 'first'
  | 'second'
  | 'third';
export type CourseGrade = Grade | 'all';

export interface AppUser {
  uid: string;
  name: string;
  /** اسم مُطبَّع للبحث (بدون تشكيل وتوحيد الألف والياء والتاء المربوطة) */
  nameLower: string;
  email: string;
  phone: string;
  parentPhone: string;
  /** null لحساب أُنشئ مباشرة في Firebase Authentication ولم يُكمل بياناته بعد */
  grade: Grade | null;
  governorate: string;
  role: UserRole;
  blocked: boolean;
  deviceId: string | null;
  deviceLabel: string | null;
  deviceUpdatedAt: Timestamp | null;
  deviceResetAt: Timestamp | null;
  points: number;
  examPoints: number;
  attendancePoints: number;
  /** كود التأكيد اللي بيتكتب في رسالة واتساب — بيغيّر كل مرة */
  verificationCode?: string;
  /** حالة تأكيد الرقم: الطالب بيفضل شغّال زي ما هو، والحالة للعرض بس */
  phoneStatus?: PhoneStatus;
  phoneVerifiedAt?: Timestamp | null;
  phoneVerifiedBy?: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/* ───────────────────────────── الكورسات ───────────────────────────── */

export type SubscriptionType = 'monthly' | 'term' | 'year';

export interface Course {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  grade: CourseGrade;
  price: number;
  imageUrl: string;
  subscriptionType: SubscriptionType;
  durationMonths: number;
  features: string[];
  published: boolean;
  order: number;
  sectionsCount: number;
  lecturesCount: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CourseSection {
  id: string;
  courseId: string;
  title: string;
  description: string;
  order: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Lecture {
  id: string;
  courseId: string;
  sectionId: string;
  title: string;
  description: string;
  order: number;
  durationMinutes: number;
  /** محاضرة مجانية للمعاينة قبل الاشتراك */
  isPreview: boolean;
  hasExam: boolean;
  examId: string | null;
  attachmentsCount: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type AttachmentType = 'pdf' | 'image';

export interface Attachment {
  id: string;
  name: string;
  /** رابط مباشر للملف (PDF أو صورة) — يفتحه الطالب في تبويب جديد */
  url: string;
  type: AttachmentType;
  /** الحجم بالبايت — اختياري (غير معروف للروابط الخارجية) */
  size?: number;
}

export interface LectureSecret {
  id: string;
  courseId: string;
  lectureId: string;
  /** معرّف فيديو يوتيوب — يظهر للمشتركين فقط */
  videoId: string;
  attachments: Attachment[];
  updatedAt: Timestamp;
}

/* ───────────────────────────── الامتحانات ───────────────────────────── */

export type QuestionType = 'mcq' | 'true_false';

/** متى تظهر الإجابات الصحيحة: بعد أول محاولة أو بعد آخر محاولة مسموحة */
export type RevealMode = 'after_first' | 'after_last';

export interface ExamStats {
  submissions: number;
  sumScore: number;
  avgScore: number;
  passCount: number;
}

export interface Exam {
  id: string;
  courseId: string;
  lectureId: string;
  title: string;
  description: string;
  durationMinutes: number;
  attemptsAllowed: number;
  /** أقل نسبة مشاهدة من فيديو المحاضرة تُسمح بفتح الامتحان */
  minWatchPercent: number;
  passPercent: number;
  questionCount: number;
  totalMarks: number;
  /**
   * متى تظهر الإجابات الصحيحة للطالب — المصدر الوحيد للحقيقة:
   *  - after_first: بعد أول محاولة مصحّحة.
   *  - after_last: بعد آخر محاولة مسموحة فقط (الافتراضي لو الحقل مش موجود).
   */
  revealMode: RevealMode;
  /**
   * @deprecated للتوافق فقط — كان يتحكم في ظهور الإجابات قبل revealMode،
   * دلوقتي بيتحفظ كنقطة توافق (revealMode == 'after_first') ومش بيتحكم في أي حاجة.
   */
  revealAnswers: boolean;
  published: boolean;
  stats: ExamStats;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Question {
  id: string;
  examId: string;
  /** نص السؤال — ممكن يكون فاضي لو السؤال صورة فقط (بس لازم واحد منهم على الأقل) */
  text: string;
  /** صورة السؤال (data URL ≤ MAX_QUESTION_IMAGE_CHARS) — اختيارية */
  imageUrl?: string;
  type: QuestionType;
  options: string[];
  marks: number;
  order: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface QuestionKey {
  id: string;
  examId: string;
  correctIndex: number;
  explanation: string;
}

export interface QuestionWithKey extends Question {
  correctIndex: number;
  explanation: string;
}

export interface ExamProgress {
  id: string;
  uid: string;
  examId: string;
  courseId: string;
  attemptsUsed: number;
  bestScore: number;
  bestPoints: number;
  lastScore: number;
  lastAttemptId: string;
  updatedAt: Timestamp;
}

export type AttemptStatus = 'in_progress' | 'submitted' | 'graded';

export interface ExamAttempt {
  id: string;
  uid: string;
  examId: string;
  courseId: string;
  attemptNumber: number;
  status: AttemptStatus;
  answers: Record<string, number>;
  startedAt: Timestamp;
  expiresAt: Timestamp;
  submittedAt: Timestamp | null;
  gradedAt: Timestamp | null;
  score: number | null;
  correctCount: number | null;
  totalQuestions: number | null;
  earnedMarks: number | null;
  totalMarks: number | null;
  scorePercent: number | null;
  passed: boolean | null;
  pointsAwarded: number | null;
  review: ReviewItem[];
}

/* ───────────────────────────── التقدّم ───────────────────────────── */

export interface LectureProgress {
  id: string;
  uid: string;
  courseId: string;
  lectureId: string;
  /** ثوانٍ تمت مشاهدتها فعلياً (لا تتأثر بتقديم شريط الفيديو) */
  watchedSeconds: number;
  lastPosition: number;
  duration: number;
  percent: number;
  completed: boolean;
  updatedAt: Timestamp;
}

export interface CourseProgress {
  id: string;
  uid: string;
  courseId: string;
  completedLectures: number;
  totalLectures: number;
  percent: number;
  lastLectureId: string;
  lastPosition: number;
  updatedAt: Timestamp;
}

export interface WatchState {
  id: string;
  uid: string;
  courseId: string;
  lectureId: string;
  position: number;
  duration: number;
  updatedAt: Timestamp;
}

/* ───────────────────────────── الدفع والاشتراكات ───────────────────────────── */

export type PaymentMethod = 'vodafone_cash' | 'instapay';

/** حالة تأكيد رقم الموبايل: مش مؤكد / مؤكد / مرفوض */
export type PhoneStatus = 'unverified' | 'verified' | 'rejected';
export type PaymentStatus = 'pending' | 'approved' | 'rejected';
export type SubscriptionStatus = 'active' | 'expired' | 'cancelled';
export type SubscriptionSource = 'payment' | 'manual' | 'gateway' | 'code';

export interface PaymentRequest {
  id: string;
  uid: string;
  userName: string;
  userPhone: string;
  userGrade: Grade;
  courseId: string;
  courseTitle: string;
  amount: number;
  method: PaymentMethod;
  // اختياريان: الطلبات الجديدة لا ترسلهما (الإيصال وحده الدليل)،
  // والطلبات القديمة المحفوظة في Firestore قد تحتويهما فتُعرض كما هي.
  senderNumber?: string;
  transactionRef?: string;
  /** رابط صورة الإيصال: data URL مضغوط داخل الطلب (خاص) أو رابط خارجي */
  receiptUrl: string;
  status: PaymentStatus;
  rejectionReason: string | null;
  createdAt: Timestamp;
  reviewedAt: Timestamp | null;
  reviewedBy: string | null;
}

export interface Subscription {
  id: string;
  uid: string;
  userName: string;
  userPhone: string;
  courseId: string;
  courseTitle: string;
  status: SubscriptionStatus;
  startAt: Timestamp;
  endAt: Timestamp;
  source: SubscriptionSource;
  paymentRequestId: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  /** معرّف كود التفعيل الذي فتح هذا الاشتراك — اختياري للاشتراكات القديمة */
  redeemCodeId?: string | null;
}

/* ───────────────────────────── أكواد التفعيل ───────────────────────────── */

/**
 * كود تفعيل يفتح كورساً واحداً لمدة يحددها المستر.
 * معرّف المستند = الكود نفسه (بلا شرطات) حتى لا يحفظ المتصفح قائمة ولا نحتاج فهارس.
 */
export interface ActivationCode {
  /** نفس الكود (بلا شرطات) — معرّف المستند */
  id: string;
  /** نفس الكود (بلا شرطات) */
  code: string;
  kind: 'subscription';
  courseId: string;
  courseTitle: string;
  durationDays: number;
  status: 'unused' | 'used';
  note: string;
  /** null = بلا تاريخ انتهاء */
  expiresAt: Timestamp | null;
  createdAt: Timestamp;
  createdBy: string;
  usedBy: string | null;
  usedByName: string | null;
  usedAt: Timestamp | null;
  subscriptionId: string | null;
}

/* ───────────────────────────── السنتر والحضور ───────────────────────────── */

export interface Group {
  id: string;
  name: string;
  grade: Grade;
  schedule: string;
  description: string;
  active: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface GroupMember {
  id: string;
  groupId: string;
  uid: string;
  userName: string;
  userPhone: string;
  joinedAt: Timestamp;
}

export interface AttendanceSession {
  id: string;
  groupId: string;
  groupName: string;
  title: string;
  sessionDate: Timestamp;
  isOpen: boolean;
  createdAt: Timestamp;
  closedAt: Timestamp | null;
}

export interface AttendanceSecret {
  id: string;
  code: string;
}

export interface AttendanceRecord {
  id: string;
  sessionId: string;
  groupId: string;
  groupName: string;
  sessionTitle: string;
  uid: string;
  userName: string;
  /** كود الحضور الذي أدخله الطالب — تتحقق منه Security Rules عند الإنشاء */
  code: string;
  createdAt: Timestamp;
  points: number;
}

/* ───────────────────────────── النقاط والإشعارات والإعدادات ───────────────────────────── */

export interface LeaderboardEntry {
  id: string;
  uid: string;
  name: string;
  grade: Grade;
  points: number;
  examsCount: number;
  updatedAt: Timestamp;
}

export type NotificationType = 'payment' | 'exam' | 'attendance' | 'system';

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  createdAt: Timestamp;
}

export interface Testimonial {
  id: string;
  name: string;
  grade: string;
  text: string;
  rating: number;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface SiteSettings {
  platformName: string;
  teacherName: string;
  teacherTitle: string;
  subject: string;
  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl: string;
  aboutTitle: string;
  bio: string;
  bioHighlights: string[];
  stats: {
    students: number;
    years: number;
    successRate: number;
    lectures: number;
  };
  phone: string;
  whatsapp: string;
  facebook: string;
  instagram: string;
  tiktok: string;
  youtube: string;
  telegram: string;
  announcement: string;
  testimonials: Testimonial[];
  faqs: FaqItem[];
  updatedAt?: Timestamp;
}

/** بيانات الدفع — تُقرأ للمستخدمين المسجّلين فقط (settings/payment) */
export interface PaymentSettings {
  vodafoneCashNumber: string;
  instapayAddress: string;
  paymentNotes: string;
  updatedAt?: Timestamp;
}

/* ───────────────────────────── أنواع مساعدة ───────────────────────────── */

export interface Page<T> {
  items: T[];
  cursor: unknown[] | null;
  hasMore: boolean;
}

export interface CourseBundle {
  course: Course;
  sections: CourseSection[];
  lectures: Lecture[];
}
