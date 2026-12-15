import { backend } from '@/lib/backend';
import { where } from '@/lib/db/types';
import { byNewest, paginate } from '@/lib/db/clientQuery';
import { cachedFetch, invalidateCache } from '@/lib/cache';
import { normalizeArabic } from '@/lib/utils';
import { getAllCourses } from './courses';
import { getAllExams } from './exams';
import { countActiveSubscriptions } from './subscriptions';
import { getUser, setPhoneVerification } from './users';
import type { AppUser, ExamAttempt, Page, PaymentRequest, Subscription, UserRole } from '@/types/models';

const { db } = backend;

export interface AdminStats {
  students: number;
  activeSubscriptions: number;
  pendingPayments: number;
  courses: number;
  lectures: number;
  exams: number;
  avgExamScore: number | null;
  /** محاولات سُلِّمت وتنتظر التصحيح التلقائي */
  pendingGrading: number;
  /** سجلات حضور لم تُضف نقاطها بعد */
  pendingAttendance: number;
}

const STUDENTS_KEY = 'admin:students';
const STUDENTS_TTL = 30_000;

/**
 * كل الطلاب مرتبين بالأحدث — استعلام واحد فقط (role == student) بلا فهرس مركّب.
 * القائمة تُكاش 30 ثانية لأن الترتيب والبحث وترقيم الصفحات تتم في المتصفح.
 */
async function loadStudents(): Promise<AppUser[]> {
  return cachedFetch<AppUser[]>(STUDENTS_KEY, STUDENTS_TTL, async () => {
    const snap = await db.getDocs<AppUser>(db.query(db.collection('users'), where('role', '==', 'student')));
    return snap.docs.map((doc) => doc.data() as AppUser).sort(byNewest('createdAt'));
  });
}

function invalidateStudents(): void {
  invalidateCache(STUDENTS_KEY);
}

/** قائمة الطلاب — ترقيم صفحات في المتصفح (بدون مستمعين لحظيين) */
export async function getStudentsPage(cursor: unknown[] | null, pageSize: number): Promise<Page<AppUser>> {
  return paginate(await loadStudents(), cursor, pageSize);
}

/** بحث بالاسم أو البريد أو رقم الموبايل — الفلترة والترتيب في المتصفح */
export async function searchStudents(term: string, cursor: unknown[] | null, pageSize: number): Promise<Page<AppUser>> {
  const query = term.trim();
  const digits = query.replace(/\D/g, '');
  const isPhone = digits.length > 0 && /^[0-9+\s-]+$/.test(query);
  const normalized = normalizeArabic(query);
  const emailTerm = query.toLowerCase();

  const students = await loadStudents();
  const matches = students.filter((user) => {
    if (isPhone) return (user.phone ?? '').includes(digits) || (user.parentPhone ?? '').includes(digits);
    return normalizeArabic(user.name ?? '').includes(normalized) || (user.email ?? '').toLowerCase().includes(emailTerm);
  });
  const sorted = isPhone
    ? matches.sort((a, b) => (a.phone ?? '').localeCompare(b.phone ?? ''))
    : matches.sort((a, b) => (a.nameLower ?? '').localeCompare(b.nameLower ?? '', 'ar'));
  return paginate(sorted, cursor, pageSize);
}

/** يجلب ملفات المستخدمين دفعة واحدة (صفحة نتائج واحدة) */
export async function getUsersByIds(uids: string[]): Promise<Record<string, AppUser>> {
  const unique = Array.from(new Set(uids)).slice(0, 50);
  const users = await Promise.all(unique.map((uid) => getUser(uid)));
  const out: Record<string, AppUser> = {};
  users.forEach((user) => {
    if (user) out[user.uid] = user;
  });
  return out;
}

export async function setUserBlocked(uid: string, blocked: boolean): Promise<void> {
  await db.updateDoc(db.doc(`users/${uid}`), { blocked, updatedAt: db.serverTimestamp() });
  invalidateStudents();
}

/** إعادة تعيين الجهاز: يخرج الطالب من جهازه الحالي ليتمكّن من الدخول من جهاز جديد */
export async function resetUserDevice(uid: string): Promise<void> {
  await db.updateDoc(db.doc(`users/${uid}`), {
    deviceId: null,
    deviceLabel: null,
    deviceResetAt: db.serverTimestamp(),
    updatedAt: db.serverTimestamp(),
  });
  invalidateStudents();
}

/** ترقية حساب إلى مشرف أو إرجاعه طالباً (للمشرف فقط) */
export async function setUserRole(uid: string, role: UserRole): Promise<void> {
  await db.updateDoc(db.doc(`users/${uid}`), { role, updatedAt: db.serverTimestamp() });
  invalidateStudents();
}

/** قائمة المشرفين الحاليين — استعلام واحد فقط (role == admin) */
export async function listAdmins(): Promise<AppUser[]> {
  const snap = await db.getDocs<AppUser>(db.query(db.collection('users'), where('role', '==', 'admin')));
  return snap.docs.map((doc) => doc.data() as AppUser).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
}

/** يبحث عن حساب مسجّل ببريده الإلكتروني (للمشرف فقط) */
export async function findUserByEmail(email: string): Promise<AppUser | null> {
  const target = email.trim().toLowerCase();
  if (!target) return null;
  const snap = await db.getDocs<AppUser>(db.query(db.collection('users')));
  return snap.docs.map((doc) => doc.data() as AppUser).find((user) => (user.email ?? '').toLowerCase() === target) ?? null;
}

export async function getStudentSubscriptions(uid: string): Promise<Subscription[]> {
  const snap = await db.getDocs<Subscription>(db.query(db.collection('subscriptions'), where('uid', '==', uid)));
  return snap.docs.map((doc) => doc.data() as Subscription).sort((a, b) => b.endAt.toMillis() - a.endAt.toMillis());
}

export async function getStudentPayments(uid: string): Promise<PaymentRequest[]> {
  const snap = await db.getDocs<PaymentRequest>(db.query(db.collection('paymentRequests'), where('uid', '==', uid)));
  return snap.docs.map((doc) => doc.data() as PaymentRequest).sort(byNewest('createdAt')).slice(0, 50);
}

export async function getStudentAttempts(uid: string): Promise<ExamAttempt[]> {
  const snap = await db.getDocs<ExamAttempt>(db.query(db.collection('examAttempts'), where('uid', '==', uid)));
  return snap.docs
    .map((doc) => doc.data() as ExamAttempt)
    .filter((attempt) => attempt.status === 'graded')
    .sort(byNewest('submittedAt'))
    .slice(0, 50);
}

/** إحصائيات لوحة التحكم — كل استعلام بشرط واحد فقط (لا فهارس مركّبة) */
export async function getDashboardStats(): Promise<AdminStats> {
  const [students, activeSubscriptions, pendingPayments, courses, exams, pendingGrading, pendingAttendance] = await Promise.all([
    db.getCount(db.query(db.collection('users'), where('role', '==', 'student'))),
    countActiveSubscriptions(),
    db.getCount(db.query(db.collection('paymentRequests'), where('status', '==', 'pending'))),
    getAllCourses(),
    getAllExams(),
    db.getCount(db.query(db.collection('examAttempts'), where('status', '==', 'submitted'))),
    db.getCount(db.query(db.collection('attendanceRecords'), where('points', '==', 0))),
  ]);
  const withSubmissions = exams.filter((exam) => exam.stats.submissions > 0);
  const avgExamScore =
    withSubmissions.length > 0
      ? Math.round(withSubmissions.reduce((sum, exam) => sum + exam.stats.avgScore, 0) / withSubmissions.length)
      : null;
  return {
    students,
    activeSubscriptions,
    pendingPayments,
    courses: courses.length,
    lectures: courses.reduce((sum, course) => sum + course.lecturesCount, 0),
    exams: exams.length,
    avgExamScore,
    pendingGrading,
    pendingAttendance,
  };
}

/** الأدمن: تأكيد أو رفض رقم الطالب، مع تحديث قائمة الطلاب المخزّنة */
export async function setStudentPhoneVerification(
  uid: string,
  status: 'verified' | 'rejected',
  adminUid: string,
): Promise<void> {
  await setPhoneVerification(uid, status, adminUid);
  invalidateStudents();
}
