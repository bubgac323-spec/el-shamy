import { backend } from '@/lib/backend';
import { limit, orderBy, startAfter, where, type QueryConstraint } from '@/lib/db/types';
import { normalizeArabic } from '@/lib/utils';
import { getAllCourses } from './courses';
import { getAllExams } from './exams';
import { countActiveSubscriptions } from './subscriptions';
import { getUser } from './users';
import type { AppUser, ExamAttempt, Page, PaymentRequest, Subscription } from '@/types/models';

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

function toPage<T>(docs: Array<{ data(): T | undefined }>, cursorOf: (item: T) => unknown[], pageSize: number): Page<T> {
  const hasMore = docs.length > pageSize;
  const visible = docs.slice(0, pageSize);
  const items = visible.map((doc) => doc.data() as T);
  return {
    items,
    cursor: hasMore && items.length > 0 ? cursorOf(items[items.length - 1]) : null,
    hasMore,
  };
}

/** قائمة الطلاب — ترقيم صفحات بالمؤشر (بدون مستمعين لحظيين) */
export async function getStudentsPage(cursor: unknown[] | null, pageSize: number): Promise<Page<AppUser>> {
  const constraints: QueryConstraint[] = [
    where('role', '==', 'student'),
    orderBy('createdAt', 'desc'),
    limit(pageSize + 1),
  ];
  if (cursor) constraints.push(startAfter(...cursor));
  const snap = await db.getDocs<AppUser>(db.query(db.collection('users'), ...constraints));
  return toPage(snap.docs, (user) => [user.createdAt], pageSize);
}

/** بحث بالاسم (بادئة) أو برقم الموبايل (تطابق أو بادئة) */
export async function searchStudents(term: string, cursor: unknown[] | null, pageSize: number): Promise<Page<AppUser>> {
  const query = term.trim();
  const digits = query.replace(/\D/g, '');
  const isPhone = digits.length > 0 && /^[0-9+\s-]+$/.test(query);

  const constraints: QueryConstraint[] = [];
  const cursorOf = (user: AppUser): unknown[] => (isPhone ? [user.phone] : [user.nameLower]);
  if (isPhone) {
    constraints.push(where('phone', '>=', digits), where('phone', '<=', `${digits}\uf8ff`), orderBy('phone', 'asc'));
  } else {
    const normalized = normalizeArabic(query);
    constraints.push(
      where('nameLower', '>=', normalized),
      where('nameLower', '<=', `${normalized}\uf8ff`),
      orderBy('nameLower', 'asc'),
    );
  }
  constraints.push(limit(pageSize + 1));
  if (cursor) constraints.push(startAfter(...cursor));

  const snap = await db.getDocs<AppUser>(db.query(db.collection('users'), ...constraints));
  return toPage(snap.docs, cursorOf, pageSize);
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
}

/** إعادة تعيين الجهاز: يخرج الطالب من جهازه الحالي ليتمكّن من الدخول من جهاز جديد */
export async function resetUserDevice(uid: string): Promise<void> {
  await db.updateDoc(db.doc(`users/${uid}`), {
    deviceId: null,
    deviceLabel: null,
    deviceResetAt: db.serverTimestamp(),
    updatedAt: db.serverTimestamp(),
  });
}

export async function getStudentSubscriptions(uid: string): Promise<Subscription[]> {
  const snap = await db.getDocs<Subscription>(db.query(db.collection('subscriptions'), where('uid', '==', uid)));
  return snap.docs.map((doc) => doc.data() as Subscription).sort((a, b) => b.endAt.toMillis() - a.endAt.toMillis());
}

export async function getStudentPayments(uid: string): Promise<PaymentRequest[]> {
  const snap = await db.getDocs<PaymentRequest>(
    db.query(db.collection('paymentRequests'), where('uid', '==', uid), orderBy('createdAt', 'desc'), limit(50)),
  );
  return snap.docs.map((doc) => doc.data() as PaymentRequest);
}

export async function getStudentAttempts(uid: string): Promise<ExamAttempt[]> {
  const snap = await db.getDocs<ExamAttempt>(
    db.query(
      db.collection('examAttempts'),
      where('uid', '==', uid),
      where('status', '==', 'graded'),
      orderBy('submittedAt', 'desc'),
      limit(50),
    ),
  );
  return snap.docs.map((doc) => doc.data() as ExamAttempt);
}

/** إحصائيات لوحة التحكم — استعلامات تجميعية (لا تقرأ المستندات) */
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
