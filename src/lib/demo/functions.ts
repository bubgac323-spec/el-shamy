import { db, setDemoWriteHook } from '@/lib/db/demoAdapter';
import { generateId } from '@/lib/utils';
import { ATTENDANCE_POINTS, gradeAttempt as gradeAnswers, type GradableKey, type GradableQuestion } from '@shared/examGrading';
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

/**
 * محاكاة محلية لـ Cloud Functions في وضع المعاينة.
 * المنطق مطابق لما في functions/src/index.ts (الإنتاج) ويستخدم نفس دالة التصحيح المشتركة.
 */

const scheduled = new Set<string>();

function schedule(key: string, job: () => Promise<void>): void {
  if (scheduled.has(key)) return;
  scheduled.add(key);
  setTimeout(() => {
    void job()
      .catch((error: unknown) => console.error('[demo-functions]', error))
      .finally(() => scheduled.delete(key));
  }, 350);
}

export function handleDemoWrite(path: string): void {
  const slash = path.indexOf('/');
  if (slash === -1) return;
  const collection = path.slice(0, slash);
  const id = path.slice(slash + 1);
  if (collection === 'examAttempts') schedule(`grade:${id}`, () => runGrading(id));
  if (collection === 'attendanceRecords') schedule(`attend:${id}`, () => awardAttendance(id));
}

async function runGrading(attemptId: string): Promise<void> {
  const attemptRef = db.doc(`examAttempts/${attemptId}`);
  const attemptSnap = await db.getDoc<ExamAttempt>(attemptRef);
  if (!attemptSnap.exists) return;
  const attempt = attemptSnap.data();
  if (!attempt || attempt.status !== 'submitted') return;

  const [examSnap, questionsSnap, keysSnap, userSnap] = await Promise.all([
    db.getDoc<Exam>(db.doc(`exams/${attempt.examId}`)),
    db.getDocs<Question>(db.query(db.collection(`exams/${attempt.examId}/questions`))),
    db.getDocs<QuestionKey>(db.query(db.collection(`exams/${attempt.examId}/answerKeys`))),
    db.getDoc<AppUser>(db.doc(`users/${attempt.uid}`)),
  ]);
  const exam = examSnap.data();
  if (!exam) return;

  const questions: GradableQuestion[] = questionsSnap.docs.map((doc) => {
    const q = doc.data() as Question;
    return { id: q.id, text: q.text, type: q.type, options: q.options, marks: q.marks };
  });
  const keys: Record<string, GradableKey> = {};
  for (const doc of keysSnap.docs) {
    const key = doc.data() as QuestionKey;
    keys[key.id] = { correctIndex: key.correctIndex, explanation: key.explanation };
  }

  const result = gradeAnswers(questions, keys, attempt.answers ?? {}, exam.passPercent, exam.revealAnswers);
  const user = userSnap.data();

  await db.runTransaction(async (tx) => {
    const fresh = await tx.get<ExamAttempt>(attemptRef);
    if (!fresh.exists || fresh.data()?.status !== 'submitted') return;

    const progressRef = db.doc(`examProgress/${attempt.uid}_${attempt.examId}`);
    const progressSnap = await tx.get<ExamProgress>(progressRef);
    const previous = progressSnap.data();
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
      const boardRef = db.doc(`leaderboards/${attempt.courseId}/students/${attempt.uid}`);
      const boardSnap = await tx.get<LeaderboardEntry>(boardRef);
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
    const examFresh = await tx.get<Exam>(examRef);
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
}

async function awardAttendance(recordId: string): Promise<void> {
  const recordRef = db.doc(`attendanceRecords/${recordId}`);
  const snap = await db.getDoc<AttendanceRecord>(recordRef);
  if (!snap.exists) return;
  const record = snap.data();
  if (!record || record.points > 0) return;

  await db.runTransaction(async (tx) => {
    const fresh = await tx.get<AttendanceRecord>(recordRef);
    if (!fresh.exists || (fresh.data()?.points ?? 0) > 0) return;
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
}

setDemoWriteHook(handleDemoWrite);
