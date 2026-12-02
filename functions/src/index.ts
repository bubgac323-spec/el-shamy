/**
 * Cloud Functions — منصة الشامي
 *
 *  1) gradeExamAttempt: تصحيح تلقائي فوري عند تسليم الطالب للامتحان + إضافة النقاط + تحديث لوحة الشرف.
 *  2) recordAttendance: awarding نقاط الحضور عند تسجيل الطالب حضوره بكود الحصة.
 *
 * تستخدم نفس دالة التصحيح المشتركة (shared/examGrading) المستخدمة في وضع المعاينة،
 * فلا يوجد اختلاف في منطق الدرجات بين البيئتين.
 */
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions';
import { ATTENDANCE_POINTS, gradeAttempt, type GradableKey, type GradableQuestion } from '../../shared/examGrading';

initializeApp();

const db = getFirestore();
const REGION = 'us-central1';

interface AttemptData {
  uid: string;
  examId: string;
  courseId: string;
  attemptNumber: number;
  status: string;
  answers?: Record<string, unknown>;
}

interface ExamData {
  title: string;
  passPercent: number;
  revealAnswers: boolean;
  stats?: { submissions: number; sumScore: number; avgScore: number; passCount: number };
}

interface ExamProgressData {
  attemptsUsed?: number;
  bestScore?: number;
  bestPoints?: number;
}

interface QuestionData {
  id: string;
  text: string;
  type: 'mcq' | 'true_false';
  options: string[];
  marks: number;
}

interface QuestionKeyData {
  id: string;
  correctIndex: number;
  explanation?: string;
}

export const gradeExamAttempt = onDocumentUpdated(
  { document: 'examAttempts/{attemptId}', region: REGION, retry: false },
  async (event) => {
    const before = event.data?.before.data() as AttemptData | undefined;
    const after = event.data?.after.data() as AttemptData | undefined;
    if (!before || !after) return;
    if (before.status === after.status || after.status !== 'submitted') return;

    const attemptId = event.params.attemptId;
    const attemptRef = db.doc(`examAttempts/${attemptId}`);

    const [examSnap, questionsSnap, keysSnap, userSnap] = await Promise.all([
      db.doc(`exams/${after.examId}`).get(),
      db.collection(`exams/${after.examId}/questions`).get(),
      db.collection(`exams/${after.examId}/answerKeys`).get(),
      db.doc(`users/${after.uid}`).get(),
    ]);

    const exam = examSnap.data() as ExamData | undefined;
    if (!exam) {
      logger.error('Exam not found', { examId: after.examId, attemptId });
      return;
    }

    const questions: GradableQuestion[] = questionsSnap.docs.map((doc) => {
      const q = doc.data() as QuestionData;
      return { id: q.id, text: q.text, type: q.type, options: q.options, marks: q.marks };
    });
    const keys: Record<string, GradableKey> = {};
    for (const doc of keysSnap.docs) {
      const key = doc.data() as QuestionKeyData;
      keys[key.id] = { correctIndex: key.correctIndex, explanation: key.explanation };
    }

    const result = gradeAttempt(questions, keys, after.answers ?? {}, exam.passPercent, exam.revealAnswers);
    const user = userSnap.data() as { name?: string; grade?: string } | undefined;

    await db.runTransaction(async (tx) => {
      const fresh = await tx.get(attemptRef);
      if (!fresh.exists || (fresh.data() as AttemptData).status !== 'submitted') return;

      const progressRef = db.doc(`examProgress/${after.uid}_${after.examId}`);
      const progressSnap = await tx.get(progressRef);
      const previous = progressSnap.data() as ExamProgressData | undefined;
      const previousBest = previous?.bestPoints ?? 0;
      const delta = Math.max(0, result.points - previousBest);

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
        gradedAt: FieldValue.serverTimestamp(),
      });

      tx.set(
        progressRef,
        {
          id: progressRef.id,
          uid: after.uid,
          examId: after.examId,
          courseId: after.courseId,
          attemptsUsed: Math.max((previous?.attemptsUsed ?? 0) + 1, after.attemptNumber),
          bestScore: Math.max(previous?.bestScore ?? 0, result.scorePercent),
          bestPoints: Math.max(previousBest, result.points),
          lastScore: result.scorePercent,
          lastAttemptId: attemptId,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      if (delta > 0) {
        const boardRef = db.doc(`leaderboards/${after.courseId}/students/${after.uid}`);
        const boardSnap = await tx.get(boardRef);
        if (boardSnap.exists) {
          tx.update(boardRef, {
            points: FieldValue.increment(delta),
            examsCount: FieldValue.increment(previousBest > 0 ? 0 : 1),
            name: user?.name ?? (boardSnap.data() as { name?: string }).name ?? '',
            updatedAt: FieldValue.serverTimestamp(),
          });
        } else {
          tx.set(boardRef, {
            id: after.uid,
            uid: after.uid,
            name: user?.name ?? 'طالب',
            grade: user?.grade ?? 'third',
            points: delta,
            examsCount: 1,
            updatedAt: FieldValue.serverTimestamp(),
          });
        }
        tx.update(db.doc(`users/${after.uid}`), {
          points: FieldValue.increment(delta),
          examPoints: FieldValue.increment(delta),
        });
      }

      const examRef = db.doc(`exams/${after.examId}`);
      const examFresh = await tx.get(examRef);
      const stats = (examFresh.data() as ExamData | undefined)?.stats ?? {
        submissions: 0,
        sumScore: 0,
        avgScore: 0,
        passCount: 0,
      };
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

      const notificationRef = db.collection(`notifications/${after.uid}/items`).doc();
      tx.set(notificationRef, {
        type: 'exam',
        title: 'تم تصحيح امتحانك',
        body: `حصلت على ${result.scorePercent}% في ${exam.title}.`,
        link: `/exams/${after.examId}/result/${attemptId}`,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    logger.info('Exam graded', { attemptId, scorePercent: result.scorePercent });
  },
);

interface AttendanceData {
  uid: string;
  sessionTitle: string;
  points: number;
}

export const recordAttendance = onDocumentCreated(
  { document: 'attendanceRecords/{recordId}', region: REGION, retry: false },
  async (event) => {
    const record = event.data?.data() as AttendanceData | undefined;
    if (!record || record.points > 0) return;

    const recordRef = db.doc(`attendanceRecords/${event.params.recordId}`);
    await db.runTransaction(async (tx) => {
      const fresh = await tx.get(recordRef);
      if (!fresh.exists || ((fresh.data() as AttendanceData).points ?? 0) > 0) return;

      tx.update(recordRef, { points: ATTENDANCE_POINTS });
      tx.update(db.doc(`users/${record.uid}`), {
        points: FieldValue.increment(ATTENDANCE_POINTS),
        attendancePoints: FieldValue.increment(ATTENDANCE_POINTS),
      });
      tx.set(db.collection(`notifications/${record.uid}/items`).doc(), {
        type: 'attendance',
        title: 'تم تسجيل حضورك',
        body: `حصلت على ${ATTENDANCE_POINTS} نقاط لحضور ${record.sessionTitle}.`,
        link: '/dashboard/attendance',
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      });
    });
  },
);
