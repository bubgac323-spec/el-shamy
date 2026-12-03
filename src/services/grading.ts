import { backend } from '@/lib/backend';
import { where, type Unsubscribe } from '@/lib/db/types';
import { emitStatsRefresh } from '@/lib/events';
import { generateId } from '@/lib/utils';
import { ATTENDANCE_POINTS, gradeAttempt, type GradableKey, type GradableQuestion } from '@shared/examGrading';
import type {
  AppUser,
  AttendanceRecord,
  Exam,
  ExamAttempt,
  ExamProgress,
  LeaderboardEntry,
  Question,
  QuestionKey,
} from '@/types/models';

const { db } = backend;

/**
 * التصحيح التلقائي ونقاط الحضور — بدون Cloud Functions (خطة Spark المجانية).
 *
 * لا يوجد خادم يصحّح الامتحانات، ومفاتيح الإجابات لا يقرأها إلا الأدمن.
 * لذلك يعمل التصحيح من متصفح المستر: ما دامت لوحة التحكم مفتوحة، أي محاولة تُسلَّم
 * تُصحَّح فوراً وتُضاف نقاطها. في وضع المعاينة يعمل تلقائياً (يُفترض أن المستر متصل دائماً).
 */

export interface GradedAttempt {
  attemptId: string;
  examTitle: string;
  scorePercent: number;
  pointsAwarded: number;
}

/** يصحّح محاولة مُسلَّمة: الدرجة، النقاط، لوحة الشرف، إحصائيات الامتحان، وإشعار الطالب. */
export async function gradeSubmittedAttempt(attemptId: string): Promise<GradedAttempt | null> {
  const attemptRef = db.doc(`examAttempts/${attemptId}`);
  const attemptSnap = await db.getDoc<ExamAttempt>(attemptRef);
  if (!attemptSnap.exists) return null;
  const attempt = attemptSnap.data();
  if (!attempt || attempt.status !== 'submitted') return null;

  const [examSnap, questionsSnap, keysSnap, userSnap] = await Promise.all([
    db.getDoc<Exam>(db.doc(`exams/${attempt.examId}`)),
    db.getDocs<Question>(db.query(db.collection(`exams/${attempt.examId}/questions`))),
    db.getDocs<QuestionKey>(db.query(db.collection(`exams/${attempt.examId}/answerKeys`))),
    db.getDoc<AppUser>(db.doc(`users/${attempt.uid}`)),
  ]);
  const exam = examSnap.data();
  if (!exam) return null;

  const questions: GradableQuestion[] = questionsSnap.docs.map((doc) => {
    const q = doc.data() as Question;
    return { id: q.id, text: q.text, type: q.type, options: q.options, marks: q.marks, imageUrl: q.imageUrl };
  });
  const keys: Record<string, GradableKey> = {};
  for (const doc of keysSnap.docs) {
    const key = doc.data() as QuestionKey;
    keys[key.id] = { correctIndex: key.correctIndex, explanation: key.explanation };
  }

  // revealMode هو المصدر الوحيد: after_last (الافتراضي) يعني المراجعة تظهر بعد آخر محاولة مسموحة فقط.
  // محاولة رقم n بتخلّي attemptsUsed = n.
  const result = gradeAttempt(questions, keys, attempt.answers ?? {}, exam.passPercent, {
    revealMode: exam.revealMode,
    attemptsUsed: attempt.attemptNumber,
    attemptsAllowed: exam.attemptsAllowed,
  });
  const user = userSnap.data();

  let graded = false;
  let pointsAwarded = 0;

  await db.runTransaction(async (tx) => {
    // ⚠️ Firestore: كل القراءات لازم تيجي قبل أول كتابة في نفس الـ transaction.
    // لو قرأنا بعد أول write بيرفض الطلب: «Firestore transactions require all reads
    // to be executed before all writes» — وده اللي كان بيخلّي المحاولة عالقة على submitted.
    const fresh = await tx.get<ExamAttempt>(attemptRef);
    if (!fresh.exists || fresh.data()?.status !== 'submitted') return;
    graded = true;

    const progressRef = db.doc(`examProgress/${attempt.uid}_${attempt.examId}`);
    const boardRef = db.doc(`leaderboards/${attempt.courseId}/students/${attempt.uid}`);
    // نقرأ اللي محتاجينه قبل أي كتابة (اللوحة والامتحان) — حتى لو مش هنكتب فيهم.
    const [progressSnap, boardSnap, examFresh] = await Promise.all([
      tx.get<ExamProgress>(progressRef),
      tx.get<LeaderboardEntry>(boardRef),
      tx.get<Exam>(db.doc(`exams/${attempt.examId}`)),
    ]);

    const previous = progressSnap.data();
    const previousBest = previous?.bestPoints ?? 0;
    const delta = Math.max(0, result.points - previousBest);
    pointsAwarded = delta;

    /* ───── من هنا كل ما سبق قراءات؛ أي شيء بعده كتابات فقط ───── */

    tx.update(attemptRef, {
      status: 'graded',
      score: result.earnedMarks,
      correctCount: result.correctCount,
      totalQuestions: result.totalQuestions,
      earnedMarks: result.earnedMarks,
      totalMarks: result.totalMarks,
      scorePercent: result.scorePercent,
      passed: result.passed,
      pointsAwarded: delta,
      review: result.review,
      gradedAt: db.serverTimestamp(),
    });

    tx.set(
      progressRef,
      {
        id: progressRef.id,
        uid: attempt.uid,
        examId: attempt.examId,
        courseId: attempt.courseId,
        attemptsUsed: Math.max((previous?.attemptsUsed ?? 0) + 1, attempt.attemptNumber),
        bestScore: Math.max(previous?.bestScore ?? 0, result.scorePercent),
        bestPoints: Math.max(previousBest, result.points),
        lastScore: result.scorePercent,
        lastAttemptId: attemptId,
        updatedAt: db.serverTimestamp(),
      },
      { merge: true },
    );

    if (delta > 0) {
      if (boardSnap.exists) {
        tx.update(boardRef, {
          points: db.increment(delta),
          examsCount: db.increment(previousBest > 0 ? 0 : 1),
          name: user?.name ?? boardSnap.data()?.name ?? '',
          updatedAt: db.serverTimestamp(),
        });
      } else {
        tx.set(boardRef, {
          id: attempt.uid,
          uid: attempt.uid,
          name: user?.name ?? 'طالب',
          grade: user?.grade ?? 'third',
          points: delta,
          examsCount: 1,
          updatedAt: db.serverTimestamp(),
        });
      }
      tx.update(db.doc(`users/${attempt.uid}`), {
        points: db.increment(delta),
        examPoints: db.increment(delta),
      });
    }

    const examRef = db.doc(`exams/${attempt.examId}`);
    const stats = examFresh.data()?.stats ?? { submissions: 0, sumScore: 0, avgScore: 0, passCount: 0 };
    const submissions = stats.submissions + 1;
    const sumScore = stats.sumScore + result.scorePercent;
    tx.update(examRef, {
      stats: {
        submissions,
        sumScore,
        avgScore: Math.round(sumScore / submissions),
        passCount: stats.passCount + (result.passed ? 1 : 0),
      },
    });

    tx.set(db.doc(`notifications/${attempt.uid}/items/${generateId()}`), {
      type: 'exam',
      title: 'تم تصحيح امتحانك',
      body: `حصلت على ${result.scorePercent}% في ${exam.title}.`,
      link: `/exams/${attempt.examId}/result/${attemptId}`,
      read: false,
      createdAt: db.serverTimestamp(),
    });
  });

  return graded ? { attemptId, examTitle: exam.title, scorePercent: result.scorePercent, pointsAwarded } : null;
}

/**
 * يصحّح كل المحاولات المعلّقة التي سُلِّمت ولم تُصحَّح بعد.
 * يُستدعى عند فتح أي صفحة من لوحة المستر، ومن زر «صحّح المعلّق».
 * آمن للتكرار: كل محاولة تُقرأ داخل الـ transaction وتُتخطّى لو اتغيرت حالتها.
 */
export async function gradePendingAttempts(): Promise<GradedAttempt[]> {
  const snap = await db.getDocs<ExamAttempt>(
    db.query(db.collection('examAttempts'), where('status', '==', 'submitted')),
  );
  const results: GradedAttempt[] = [];
  for (const doc of snap.docs) {
    const graded = await gradeSubmittedAttempt(doc.id);
    if (graded) {
      results.push(graded);
      emitGraded({ kind: 'exam', ...graded });
    }
  }
  return results;
}

/** يضيف نقاط الحضور لسجل حضور لم تُحتسب نقاطه بعد. يُرجع عنوان الحصة عند النجاح. */
export async function awardAttendancePoints(recordId: string): Promise<string | null> {
  const recordRef = db.doc(`attendanceRecords/${recordId}`);
  const snap = await db.getDoc<AttendanceRecord>(recordRef);
  if (!snap.exists) return null;
  const record = snap.data();
  if (!record || record.points > 0) return null;

  let awarded = false;
  await db.runTransaction(async (tx) => {
    const fresh = await tx.get<AttendanceRecord>(recordRef);
    if (!fresh.exists || (fresh.data()?.points ?? 0) > 0) return;
    awarded = true;
    tx.update(recordRef, { points: ATTENDANCE_POINTS });
    tx.update(db.doc(`users/${record.uid}`), {
      points: db.increment(ATTENDANCE_POINTS),
      attendancePoints: db.increment(ATTENDANCE_POINTS),
    });
    tx.set(db.doc(`notifications/${record.uid}/items/${generateId()}`), {
      type: 'attendance',
      title: 'تم تسجيل حضورك',
      body: `حصلت على ${ATTENDANCE_POINTS} نقاط لحضور ${record.sessionTitle}.`,
      link: '/dashboard/attendance',
      read: false,
      createdAt: db.serverTimestamp(),
    });
  });

  return awarded ? record.sessionTitle : null;
}

/* ───────────────────────────── إشعارات لوحة التحكم ───────────────────────────── */

const GRADED_EVENT = 'el-shamy:graded';

export type GradedEvent =
  | ({ kind: 'exam' } & GradedAttempt)
  | { kind: 'attendance'; recordId: string; sessionTitle: string };

/** يُطلق بعد كل تصحيح أو إضافة نقاط حتى تُحدِّث لوحة التحكم نفسها وتُشعر المستر */
export function onGraded(listener: (event: GradedEvent) => void): () => void {
  const handler = (event: Event) => listener((event as CustomEvent<GradedEvent>).detail);
  window.addEventListener(GRADED_EVENT, handler);
  return () => window.removeEventListener(GRADED_EVENT, handler);
}

function emitGraded(detail: GradedEvent): void {
  window.dispatchEvent(new CustomEvent<GradedEvent>(GRADED_EVENT, { detail }));
  emitStatsRefresh();
}

/* ───────────────────────────── المشغّل ───────────────────────────── */

const MAX_RETRIES = 5;
const RETRY_DELAY_MS = 20_000;

/**
 * يبدأ التصحيح التلقائي: مستمعان لحظيان على المحاولات المُسلَّمة وسجلات الحضور غير المحتسبة.
 * يُرجع دالة إيقاف. لا يُستدعى إلا من جلسة أدمن (أو في وضع المعاينة).
 */
export function startAutoGrader(): () => void {
  let active = true;
  let attemptsOff: Unsubscribe | null = null;
  let attendanceOff: Unsubscribe | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retries = 0;
  const busy = new Set<string>();

  const run = (key: string, job: () => Promise<void>) => {
    if (!active || busy.has(key)) return;
    busy.add(key);
    void job()
      .catch((error: unknown) => console.error('[auto-grader]', key, error))
      .finally(() => busy.delete(key));
  };

  const stopListeners = () => {
    attemptsOff?.();
    attendanceOff?.();
    attemptsOff = null;
    attendanceOff = null;
  };

  const handleError = (error: Error) => {
    console.warn('[auto-grader] تعذّر متابعة الطلبات الجديدة، ستتم إعادة المحاولة.', error);
    stopListeners();
    if (!active || retries >= MAX_RETRIES) return;
    retries += 1;
    retryTimer = setTimeout(() => {
      if (active) subscribe();
    }, RETRY_DELAY_MS);
  };

  const subscribe = () => {
    attemptsOff = db.onSnapshot<ExamAttempt>(
      db.query(db.collection('examAttempts'), where('status', '==', 'submitted')),
      (snapshot) => {
        const docs = 'docs' in snapshot ? snapshot.docs : [];
        for (const doc of docs) {
          run(`exam:${doc.id}`, async () => {
            const graded = await gradeSubmittedAttempt(doc.id);
            if (graded) emitGraded({ kind: 'exam', ...graded });
          });
        }
      },
      handleError,
    );

    attendanceOff = db.onSnapshot<AttendanceRecord>(
      db.query(db.collection('attendanceRecords'), where('points', '==', 0)),
      (snapshot) => {
        const docs = 'docs' in snapshot ? snapshot.docs : [];
        for (const doc of docs) {
          run(`attendance:${doc.id}`, async () => {
            const sessionTitle = await awardAttendancePoints(doc.id);
            if (sessionTitle) emitGraded({ kind: 'attendance', recordId: doc.id, sessionTitle });
          });
        }
      },
      handleError,
    );
  };

  subscribe();

  return () => {
    active = false;
    if (retryTimer) clearTimeout(retryTimer);
    stopListeners();
  };
}
