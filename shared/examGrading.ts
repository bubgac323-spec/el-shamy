/**
 * أنواع البيانات المشتركة بين الواجهة الأمامية وطبقة التصحيح التلقائي.
 * ملف خالص (بدون أي استيراد) حتى يُستخدم من الواجهة وطبقة التصحيح معاً.
 */

export type QuestionType = 'mcq' | 'true_false';

/** متى تظهر الإجابات الصحيحة للطالب */
export type RevealMode = 'after_first' | 'after_last';

export interface GradableQuestion {
  id: string;
  text: string;
  type: QuestionType;
  options: string[];
  marks: number;
  /** صورة السؤال (اختيارية) — لازم تتنقل للمراجعة كمان */
  imageUrl?: string;
}

export interface GradableKey {
  correctIndex: number;
  explanation?: string;
}

export interface ReviewItem {
  questionId: string;
  text: string;
  /** صورة السؤال — تظهر في المراجعة لو كان السؤال بالصورة فقط أو مع نص */
  imageUrl?: string;
  type: QuestionType;
  options: string[];
  chosenIndex: number | null;
  correctIndex: number;
  isCorrect: boolean;
  marks: number;
  explanation: string;
}

export interface GradeResult {
  totalQuestions: number;
  correctCount: number;
  totalMarks: number;
  earnedMarks: number;
  scorePercent: number;
  passed: boolean;
  points: number;
  review: ReviewItem[];
}

/** نقاط لكل إجابة صحيحة */
export const POINTS_PER_CORRECT = 10;
/** مكافأة إضافية عند الحصول على الدرجة النهائية */
export const PERFECT_SCORE_BONUS = 25;
/** نقاط حضور حصة السنتر */
export const ATTENDANCE_POINTS = 5;

export function calculateExamPoints(correctCount: number, totalQuestions: number): number {
  if (totalQuestions <= 0 || correctCount <= 0) return 0;
  const base = correctCount * POINTS_PER_CORRECT;
  const bonus = correctCount === totalQuestions ? PERFECT_SCORE_BONUS : 0;
  return base + bonus;
}

/**
 * هل تظهر الإجابات الصحيحة للمحاولة دي؟
 * - after_first: بعد أول محاولة مصحّحة (أي عدد محاولات > 0).
 * - after_last (الافتراضي لو الحقل مش موجود): بعد آخر محاولة مسموحة فقط.
 */
export function shouldRevealReview(
  mode: RevealMode | undefined,
  attemptsUsed: number,
  attemptsAllowed: number,
): boolean {
  if (mode === 'after_first') return attemptsUsed >= 1;
  return attemptsAllowed > 0 && attemptsUsed >= attemptsAllowed;
}

export function normalizeAnswer(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;
}

/**
 * التصحيح التلقائي للامتحان. نفس الدالة تُستخدم في Cloud Function (الإنتاج)
 * وفي وضع المعاينة المحلي، فلا يوجد اختلاف في منطق الدرجات.
 */
export function gradeAttempt(
  questions: GradableQuestion[],
  keys: Record<string, GradableKey>,
  answers: Record<string, unknown>,
  passPercent: number,
  options: { revealMode?: RevealMode; attemptsUsed: number; attemptsAllowed: number },
): GradeResult {
  const revealAnswers = shouldRevealReview(options.revealMode, options.attemptsUsed, options.attemptsAllowed);
  const ordered = [...questions].sort((a, b) => a.id.localeCompare(b.id));
  let correctCount = 0;
  let totalMarks = 0;
  let earnedMarks = 0;
  const review: ReviewItem[] = [];

  for (const q of ordered) {
    const key = keys[q.id];
    const correctIndex = key?.correctIndex ?? 0;
    const chosenIndex = normalizeAnswer(answers[q.id]);
    const isCorrect = chosenIndex !== null && chosenIndex === correctIndex;
    const marks = Number.isFinite(q.marks) && q.marks > 0 ? q.marks : 1;
    totalMarks += marks;
    if (isCorrect) {
      correctCount += 1;
      earnedMarks += marks;
    }
    if (revealAnswers) {
      review.push({
        questionId: q.id,
        text: q.text,
        imageUrl: q.imageUrl,
        type: q.type,
        options: q.options,
        chosenIndex,
        correctIndex,
        isCorrect,
        marks,
        explanation: key?.explanation ?? '',
      });
    }
  }

  const totalQuestions = ordered.length;
  const scorePercent = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  return {
    totalQuestions,
    correctCount,
    totalMarks,
    earnedMarks,
    scorePercent,
    passed: scorePercent >= passPercent,
    points: calculateExamPoints(correctCount, totalQuestions),
    review,
  };
}
