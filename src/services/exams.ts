import { backend } from '@/lib/backend';
import { EXAM_SUBMIT_GRACE_MINUTES, MAX_QUESTION_IMAGE_CHARS } from '@/lib/constants';
import { where, type DocData, type Unsubscribe } from '@/lib/db/types';
import { byNewest, paginate } from '@/lib/db/clientQuery';
import { generateId } from '@/lib/utils';
import type {
  Exam,
  ExamAttempt,
  ExamProgress,
  Page,
  Question,
  QuestionKey,
  QuestionType,
  QuestionWithKey,
  RevealMode,
} from '@/types/models';

const { db } = backend;

export interface ExamInput {
  courseId: string;
  lectureId: string;
  title: string;
  description: string;
  durationMinutes: number;
  attemptsAllowed: number;
  minWatchPercent: number;
  passPercent: number;
  /** متى تظهر الإجابات الصحيحة — المصدر الوحيد (الافتراضي after_last) */
  revealMode: RevealMode;
  /** للتوافق فقط: يتكتب تلقائياً = (revealMode === 'after_first') ومش بيتحكم في حاجة */
  revealAnswers: boolean;
  published: boolean;
}

export interface QuestionInput {
  id?: string;
  text: string;
  /** صورة السؤال (data URL مضغوط ≤ MAX_QUESTION_IMAGE_CHARS) — السؤال نص و/أو صورة */
  imageUrl?: string;
  type: QuestionType;
  options: string[];
  correctIndex: number;
  explanation: string;
  marks: number;
}

/* ───────────────────────────── الطالب ───────────────────────────── */

export async function getExam(examId: string): Promise<Exam | null> {
  const snap = await db.getDoc<Exam>(db.doc(`exams/${examId}`));
  return snap.data() ?? null;
}

/**
 * امتحان المحاضرة — استعلام واحد فقط (courseId) بلا فهرس مركّب.
 * المحاضرة وحالة النشر تُفلتران في المتصفح، والاشتراك النشط تفرضه Security Rules.
 * (الشرط على courseId ضروري: قاعدة القراءة تعتمد على حقل courseId في المستند.)
 */
export async function getExamByLecture(courseId: string, lectureId: string): Promise<Exam | null> {
  const snap = await db.getDocs<Exam>(db.query(db.collection('exams'), where('courseId', '==', courseId)));
  return (
    snap.docs
      .map((doc) => doc.data() as Exam)
      .find((exam) => exam.lectureId === lectureId && exam.published === true) ?? null
  );
}

export async function getExamProgress(uid: string, examId: string): Promise<ExamProgress | null> {
  const snap = await db.getDoc<ExamProgress>(db.doc(`examProgress/${uid}_${examId}`));
  return snap.data() ?? null;
}

export async function getAttempts(uid: string, examId: string): Promise<ExamAttempt[]> {
  const snap = await db.getDocs<ExamAttempt>(db.query(db.collection('examAttempts'), where('uid', '==', uid)));
  return snap.docs
    .map((doc) => doc.data() as ExamAttempt)
    .filter((attempt) => attempt.examId === examId)
    .sort((a, b) => b.attemptNumber - a.attemptNumber);
}

/** محاولات الطالب التي سُلِّمت وتنتظر التصحيح التلقائي */
export async function getPendingAttempts(uid: string): Promise<ExamAttempt[]> {
  const snap = await db.getDocs<ExamAttempt>(db.query(db.collection('examAttempts'), where('uid', '==', uid)));
  return snap.docs.map((doc) => doc.data() as ExamAttempt).filter((attempt) => attempt.status === 'submitted');
}

export async function getAttempt(attemptId: string): Promise<ExamAttempt | null> {
  const snap = await db.getDoc<ExamAttempt>(db.doc(`examAttempts/${attemptId}`));
  return snap.data() ?? null;
}

/** مستمع على محاولة واحدة أثناء انتظار التصحيح التلقائي */
export function subscribeAttempt(
  attemptId: string,
  next: (attempt: ExamAttempt | null) => void,
  error?: (error: Error) => void,
): Unsubscribe {
  return db.onSnapshot<ExamAttempt>(
    db.doc(`examAttempts/${attemptId}`),
    (snap) => {
      const data = 'exists' in snap ? snap.data() : undefined;
      next(data ?? null);
    },
    error,
  );
}

export async function getQuestions(examId: string): Promise<Question[]> {
  const snap = await db.getDocs<Question>(db.query(db.collection(`exams/${examId}/questions`)));
  return snap.docs.map((doc) => doc.data() as Question).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

/**
 * يبدأ محاولة جديدة (أو يستأنف محاولة جارية).
 * رقم المحاولة = بعد آخر محاولة محفوظة (وليس عدّاد التصحيح فقط)، حتى لا تعلق المحاولة
 * المنتهية بدون تسليم في مسار الطالب. Security Rules تتحقق من:
 * الاشتراك النشط + نسبة المشاهدة + عدد المحاولات + مدة الامتحان.
 */
export async function startAttempt(exam: Exam, uid: string): Promise<ExamAttempt> {
  const [progress, attempts] = await Promise.all([getExamProgress(uid, exam.id), getAttempts(uid, exam.id)]);

  // محاولة جارية لم تنتهِ مهلة تسليمها → نكملها
  const active = attempts.find(
    (item) => item.status === 'in_progress' && item.expiresAt.toMillis() + EXAM_SUBMIT_GRACE_MINUTES * 60_000 > Date.now(),
  );
  if (active) return active;

  const highest = attempts.reduce((max, item) => Math.max(max, item.attemptNumber), 0);
  const attemptNumber = Math.max(progress?.attemptsUsed ?? 0, highest) + 1;
  if (attemptNumber > exam.attemptsAllowed) {
    throw new Error('استنفدت جميع محاولات هذا الامتحان.');
  }

  const id = `${uid}_${exam.id}_${attemptNumber}`;
  const ref = db.doc(`examAttempts/${id}`);
  const now = Date.now();
  const attempt: ExamAttempt = {
    id,
    uid,
    examId: exam.id,
    courseId: exam.courseId,
    attemptNumber,
    status: 'in_progress',
    answers: {},
    startedAt: db.Timestamp.fromMillis(now),
    expiresAt: db.Timestamp.fromMillis(now + exam.durationMinutes * 60_000),
    submittedAt: null,
    gradedAt: null,
    score: null,
    correctCount: null,
    totalQuestions: null,
    earnedMarks: null,
    totalMarks: null,
    scorePercent: null,
    passed: null,
    pointsAwarded: null,
    review: [],
  };
  await db.setDoc(ref, attempt as unknown as DocData);
  return attempt;
}

export async function saveAttemptAnswers(attemptId: string, answers: Record<string, number>): Promise<void> {
  await db.updateDoc(db.doc(`examAttempts/${attemptId}`), { answers });
}

export async function submitAttempt(attemptId: string, answers: Record<string, number>): Promise<void> {
  await db.updateDoc(db.doc(`examAttempts/${attemptId}`), {
    answers,
    status: 'submitted',
    submittedAt: db.serverTimestamp(),
  });
}

/* ───────────────────────────── الأدمن ───────────────────────────── */

export async function getAllExams(): Promise<Exam[]> {
  const snap = await db.getDocs<Exam>(db.query(db.collection('exams')));
  return snap.docs.map((doc) => doc.data() as Exam).sort(byNewest('createdAt'));
}

/**
 * امتحانات الكورس المنشورة — للطالب المشترك (الاشتراك تفرضه Security Rules).
 * استعلام واحد فقط (courseId)؛ حالة النشر والترتيب في المتصفح.
 */
export async function getPublishedExamsByCourse(courseId: string): Promise<Exam[]> {
  const snap = await db.getDocs<Exam>(db.query(db.collection('exams'), where('courseId', '==', courseId)));
  return snap.docs
    .map((doc) => doc.data() as Exam)
    .filter((exam) => exam.published === true)
    .sort(byNewest('createdAt'));
}

export async function getExamsByCourse(courseId: string): Promise<Exam[]> {
  const snap = await db.getDocs<Exam>(db.query(db.collection('exams'), where('courseId', '==', courseId)));
  return snap.docs.map((doc) => doc.data() as Exam).sort(byNewest('createdAt'));
}

/** الأسئلة مع الإجابات الصحيحة — للأدمن فقط (مفاتيح الإجابات في مجموعة محمية) */
export async function getQuestionsWithKeys(examId: string): Promise<QuestionWithKey[]> {
  const [questionsSnap, keysSnap] = await Promise.all([
    db.getDocs<Question>(db.query(db.collection(`exams/${examId}/questions`))),
    db.getDocs<QuestionKey>(db.query(db.collection(`exams/${examId}/answerKeys`))),
  ]);
  const keys = new Map(keysSnap.docs.map((doc) => [doc.id, doc.data() as QuestionKey]));
  return questionsSnap.docs
    .map((doc) => doc.data() as Question)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((question) => {
      const key = keys.get(question.id);
      return {
        ...question,
        correctIndex: key?.correctIndex ?? 0,
        explanation: key?.explanation ?? '',
      };
    });
}

export async function createExam(input: ExamInput): Promise<string> {
  const id = generateId();
  const now = db.serverTimestamp();
  const batch = db.batch();
  batch.set(db.doc(`exams/${id}`), {
    id,
    ...input,
    questionCount: 0,
    totalMarks: 0,
    stats: { submissions: 0, sumScore: 0, avgScore: 0, passCount: 0 },
    createdAt: now,
    updatedAt: now,
  });
  batch.update(db.doc(`courses/${input.courseId}/lectures/${input.lectureId}`), {
    hasExam: true,
    examId: id,
    updatedAt: now,
  });
  await batch.commit();
  return id;
}

export async function updateExam(examId: string, patch: Partial<Omit<ExamInput, 'courseId' | 'lectureId'>>): Promise<void> {
  await db.updateDoc(db.doc(`exams/${examId}`), { ...patch, updatedAt: db.serverTimestamp() });
}

/** يحذف الامتحان وأسئلته ومفاتيح إجاباته ويحدّث المحاضرة المرتبطة */
export async function deleteExamCascade(examId: string): Promise<void> {
  const snap = await db.getDoc<Exam>(db.doc(`exams/${examId}`));
  const exam = snap.data();
  if (!exam) return;

  const [questions, keys] = await Promise.all([
    db.getDocs(db.query(db.collection(`exams/${examId}/questions`))),
    db.getDocs(db.query(db.collection(`exams/${examId}/answerKeys`))),
  ]);
  const paths = [...questions.docs.map((d) => d.path), ...keys.docs.map((d) => d.path), `exams/${examId}`];
  for (let i = 0; i < paths.length; i += 400) {
    const batch = db.batch();
    for (const path of paths.slice(i, i + 400)) batch.delete(db.doc(path));
    if (i + 400 >= paths.length) {
      batch.update(db.doc(`courses/${exam.courseId}/lectures/${exam.lectureId}`), {
        hasExam: false,
        examId: null,
        updatedAt: db.serverTimestamp(),
      });
    }
    await batch.commit();
  }
}

async function refreshExamCounts(examId: string): Promise<void> {
  const snap = await db.getDocs<Question>(db.query(db.collection(`exams/${examId}/questions`)));
  const totalMarks = snap.docs.reduce((sum, doc) => sum + (doc.data()?.marks ?? 0), 0);
  await db.updateDoc(db.doc(`exams/${examId}`), {
    questionCount: snap.size,
    totalMarks,
    updatedAt: db.serverTimestamp(),
  });
}

export async function saveQuestion(examId: string, input: QuestionInput): Promise<void> {
  // سؤال فاضي (لا نص ولا صورة) ممنوع — السؤال لازم يكون نص و/أو صورة
  if (!input.text.trim() && !input.imageUrl) {
    throw new Error('اكتب نص السؤال أو ارفع صورة له — مش ينفع سؤال من غير حاجة.');
  }
  if (input.imageUrl && input.imageUrl.length > MAX_QUESTION_IMAGE_CHARS) {
    throw new Error('صورة السؤال كبيرة جداً حتى بعد الضغط. جرّب صورة أصغر أو أوضح.');
  }
  const snap = await db.getDocs<Question>(db.query(db.collection(`exams/${examId}/questions`)));
  const isNew = !input.id;
  const id = input.id ?? generateId();
  const existing = snap.docs.find((doc) => doc.id === id)?.data();
  const order = existing?.order ?? snap.size;
  const now = db.serverTimestamp();

  const batch = db.batch();
  batch.set(
    db.doc(`exams/${examId}/questions/${id}`),
    {
      id,
      examId,
      text: input.text.trim(),
      ...(input.imageUrl ? { imageUrl: input.imageUrl } : {}),
      type: input.type,
      options: input.options.map((option) => option.trim()),
      marks: input.marks,
      order,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    },
    { merge: true },
  );
  batch.set(db.doc(`exams/${examId}/answerKeys/${id}`), {
    id,
    examId,
    correctIndex: input.correctIndex,
    explanation: input.explanation.trim(),
  });
  await batch.commit();
  if (isNew || existing?.marks !== input.marks) await refreshExamCounts(examId);
}

export async function deleteQuestion(examId: string, questionId: string): Promise<void> {
  const batch = db.batch();
  batch.delete(db.doc(`exams/${examId}/questions/${questionId}`));
  batch.delete(db.doc(`exams/${examId}/answerKeys/${questionId}`));
  await batch.commit();
  await refreshExamCounts(examId);
}

export async function reorderQuestions(examId: string, orderedIds: string[]): Promise<void> {
  const batch = db.batch();
  orderedIds.forEach((id, index) => {
    batch.update(db.doc(`exams/${examId}/questions/${id}`), { order: index, updatedAt: db.serverTimestamp() });
  });
  await batch.commit();
}

/**
 * نتائج الامتحان مرتبة بالأعلى درجة — مع ترقيم صفحات.
 * استعلام واحد فقط (examId)؛ الفلترة والترتيب والترقيم في المتصفح.
 */
export async function getExamResults(examId: string, cursor: unknown[] | null, pageSize: number): Promise<Page<ExamAttempt>> {
  const snap = await db.getDocs<ExamAttempt>(db.query(db.collection('examAttempts'), where('examId', '==', examId)));
  const graded = snap.docs
    .map((doc) => doc.data() as ExamAttempt)
    .filter((attempt) => attempt.status === 'graded')
    .sort((a, b) => (b.scorePercent ?? 0) - (a.scorePercent ?? 0) || byNewest('submittedAt')(a, b));
  return paginate(graded, cursor, pageSize);
}
