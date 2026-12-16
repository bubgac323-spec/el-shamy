import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Award, CheckCircle2, Circle, Play, RefreshCw, RotateCcw, Sparkles, Trophy, XCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { getAttempt, getExam, getExamProgress, subscribeAttempt } from '@/services/exams';
import { useAsync } from '@/hooks/useAsync';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, ErrorState, PageLoader, ZoomableImage } from '@/components/ui';
import { cn, formatDateTime, formatNumber } from '@/lib/utils';
import { isUnavailableError } from '@/lib/errors';
import type { Exam, ExamAttempt, ExamProgress } from '@/types/models';

interface ResultData {
  exam: Exam;
  attempt: ExamAttempt;
  progress: ExamProgress | null;
}

export default function ExamResultPage() {
  const { examId = '', attemptId = '' } = useParams();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [live, setLive] = useState<ExamAttempt | null>(null);
  // ملاحظة: progress يُقرأ مرة واحدة عند التحميل، فيصبح قديماً بعد التصحيح اللحظي.
  // نخزّن نسخة محدَّثة تُقرأ من جديد بمجرد وصول حالة «مصحّح».
  const [freshProgress, setFreshProgress] = useState<ExamProgress | null>(null);

  const { data, loading, error, reload } = useAsync<ResultData | null>(async () => {
    if (!profile) throw new Error('سجّل الدخول أولاً.');
    const unavailable = (err: unknown) => {
      if (isUnavailableError(err)) return null;
      throw err;
    };
    const [exam, attempt, progress] = await Promise.all([
      getExam(examId).catch(unavailable),
      getAttempt(attemptId).catch(unavailable),
      getExamProgress(profile.uid, examId),
    ]);
    // امتحان أو محاولة غير متاحة لهذا الطالب → حالة فارغة ودّية
    if (!exam || !attempt || attempt.uid !== profile.uid) return null;
    return { exam, attempt, progress };
  }, [examId, attemptId, profile?.uid]);

  useDocumentMeta({ title: data ? `نتيجة ${data.exam.title}` : 'نتيجة الامتحان', description: 'نتيجة الامتحان على منصة الشامي.', noIndex: true });

  useEffect(() => {
    if (!data || data.attempt.status === 'graded') return;
    let finished = false;
    const unsubscribe = subscribeAttempt(
      data.attempt.id,
      (updated) => {
        if (finished || !updated) return;
        setLive(updated);
        if (updated.status === 'graded') {
          finished = true;
          // المحاولة صُحِّحت الآن فعلياً — أعِد قراءة التقدّم حتى لا تظل «أفضل نتيجة»
          // و«المحاولات المتبقية» بقيم ما قبل التصحيح.
          void getExamProgress(profile?.uid ?? '', examId)
            .then((fresh) => setFreshProgress(fresh))
            .catch(() => undefined);
        }
      },
      () => undefined,
    );
    return () => {
      finished = true;
      unsubscribe();
    };
  }, [data, examId, profile?.uid]);

  if (loading && !data) return <PageLoader label="جاري تحميل النتيجة..." />;
  if (error) {
    return (
      <div className="container-app py-12">
        <ErrorState message={error} onRetry={reload} />
        <div className="mt-4 text-center">
          <ButtonLink to="/dashboard" variant="outline">
            لوحة الطالب
          </ButtonLink>
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="container-app py-12">
        <EmptyState
          icon={<Award className="h-7 w-7" aria-hidden />}
          title="النتيجة غير متاحة"
          description="لم نتمكن من العثور على نتيجة هذه المحاولة. قد تكون المحاولة غير موجودة أو لا تخص حسابك."
          action={
            <ButtonLink to="/dashboard" variant="gold">
              لوحة الطالب
            </ButtonLink>
          }
        />
      </div>
    );
  }

  const { exam } = data;
  const progress = freshProgress ?? data.progress;
  const attempt = live ?? data.attempt;

  if (attempt.status !== 'graded') {
    return (
      <div className="container-app flex min-h-[60vh] flex-col items-center justify-center py-16 text-center" role="status" aria-live="polite">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
          <CheckCircle2 className="h-8 w-8" aria-hidden />
        </span>
        <h1 className="mt-5 text-xl font-extrabold">تم تسليم امتحانك ✅</h1>
        <Badge variant="warning" className="mt-3">
          <RefreshCw className="me-1 h-3.5 w-3.5 animate-spin" aria-hidden />
          جاري التصحيح…
        </Badge>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
          إجاباتك وصلت بنجاح. التصحيح بيتم من جهاز المستر: بمجرد ما يفتح لوحة التحكم عنده بتتصحّح محاولتك
          تلقائياً في ثواني. لو المستر مش فاتح اللوحة دلوقتي، هتستنى لحد ما يفتحها — ودرجتك هتظهر هنا فوراً
          من غير ما تعمل حاجة.
        </p>
        <p className="mt-2 max-w-md text-xs leading-relaxed text-muted">
          سيب الصفحة مفتوحة لو تحب، أو اقفلها وارجع تاني — هتلاقي النتيجة هنا لما تكون جاهزة.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button variant="gold" onClick={reload} icon={<RefreshCw className="h-4 w-4" aria-hidden />}>
            تحديث النتيجة
          </Button>
          <ButtonLink to="/dashboard" variant="outline">
            لوحة الطالب
          </ButtonLink>
        </div>
        <div className="mt-8 w-full max-w-md rounded-2xl border border-line bg-surface-2 p-4 text-start">
          <p className="text-xs font-bold text-fg">إيه اللي جاي؟</p>
          <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-muted">
            <li>• المستر يفتح لوحة التحكم عنده ← المحاولة تتصحّح تلقائياً.</li>
            <li>• لما تتصحّح: تظهر الدرجة والنقاط والإجابات الصحيحة (لو الامتحان يسمح).</li>
            <li>• المحاولة الجديدة بتفتح بعد تصحيح المحاولة السابقة.</li>
          </ul>
        </div>
      </div>
    );
  }

  // بعد التصحيح قد يزيد عدّاد المحاولات المستخدمة في examProgress:
  // نأخذ أكبر الرقمين حتى لا تظهر «محاولة جديدة» متاحة وهي غير مسموحة في القواعد.
  const usedAttempts = Math.max(progress?.attemptsUsed ?? 0, attempt.attemptNumber);
  const attemptsLeft = Math.max(0, exam.attemptsAllowed - usedAttempts);
  const percent = attempt.scorePercent ?? 0;
  const passed = Boolean(attempt.passed);

  return (
    <div className="container-app max-w-4xl py-8 sm:py-12">
      <button
        type="button"
        onClick={() => navigate(`/exams/${exam.id}`)}
        className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-fg"
      >
        <ArrowRight className="h-4 w-4" aria-hidden />
        العودة للامتحان
      </button>

      <Card className="mt-4 overflow-hidden">
        <div className={cn('hero-bg px-6 py-8 text-center text-fg', !passed && 'from-red-950')}>
          <span
            className={cn(
              'mx-auto grid h-20 w-20 place-items-center rounded-full ring-4',
              passed ? 'bg-emerald-500/20 text-emerald-300 ring-emerald-400/40' : 'bg-red-500/20 text-red-300 ring-red-400/40',
            )}
          >
            {passed ? <Trophy className="h-10 w-10" aria-hidden /> : <XCircle className="h-10 w-10" aria-hidden />}
          </span>
          <h1 className="mt-4 text-2xl font-black text-fg sm:text-3xl">{passed ? 'أحسنت! اجتزت الامتحان' : 'لم تجتز الامتحان هذه المرة'}</h1>
          <p className="mt-1 text-sm text-muted">{exam.title}</p>
          <p className="mt-5 text-5xl font-black tabular text-gold-700 dark:text-gold-300 sm:text-6xl" dir="ltr">
            {formatNumber(percent)}%
          </p>
          <p className="mt-2 text-sm text-muted">
            {attempt.correctCount} إجابة صحيحة من {attempt.totalQuestions} • {attempt.earnedMarks} من {attempt.totalMarks} درجة
          </p>
          <p className="mt-1 text-xs text-muted">
            درجة النجاح {exam.passPercent}% • {formatDateTime(attempt.submittedAt)}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-3 sm:p-6">
          <div className="rounded-2xl bg-surface-2 p-4 text-center">
            <p className="text-lg font-black tabular text-fg">{attempt.attemptNumber}</p>
            <p className="text-xs text-muted">رقم المحاولة</p>
          </div>
          <div className="rounded-2xl bg-surface-2 p-4 text-center">
            <p className="flex items-center justify-center gap-1 text-lg font-black tabular text-fg">
              <Sparkles className="h-4 w-4 text-gold-600 dark:text-gold-300" aria-hidden />
              {attempt.pointsAwarded ?? 0}
            </p>
            <p className="text-xs text-muted">نقاط مكتسبة</p>
          </div>
          <div className="col-span-2 rounded-2xl bg-surface-2 p-4 text-center sm:col-span-1">
            <p className="flex items-center justify-center gap-1 text-lg font-black tabular text-fg">
              <Award className="h-4 w-4 text-gold-600 dark:text-gold-300" aria-hidden />
              {Math.round(Math.max(progress?.bestScore ?? 0, percent))}%
            </p>
            <p className="text-xs text-muted">أفضل نتيجة</p>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-line p-5 sm:flex-row sm:justify-between sm:p-6">
          <ButtonLink to={`/courses/${exam.courseId}/lectures/${exam.lectureId}`} variant="outline" icon={<Play className="h-4 w-4" aria-hidden />}>
            مراجعة المحاضرة
          </ButtonLink>
          {attemptsLeft > 0 && (
            <Button variant="gold" onClick={() => navigate(`/exams/${exam.id}`)} icon={<RotateCcw className="h-4 w-4" aria-hidden />}>
              محاولة جديدة ({attemptsLeft} متبقية)
            </Button>
          )}
        </div>
      </Card>

      {/* مراجعة الإجابات */}
      <section className="mt-8">
        <h2 className="text-lg font-extrabold">مراجعة الإجابات</h2>
        {attempt.review.length === 0 ? (
          <Alert variant="info" className="mt-4">
            الإجابات الصحيحة هتظهر بعد آخر محاولة مسموحة. راجع المحاضرة، وكمّل محاولاتك الأول.
          </Alert>
        ) : (
          <ol className="mt-4 space-y-4">
            {attempt.review.map((item, index) => (
              <li key={item.questionId}>
                <Card className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-sm font-bold leading-relaxed sm:text-base">
                      {item.text ? `${index + 1}. ${item.text}` : `السؤال ${index + 1}`}
                    </h3>
                    <Badge variant={item.isCorrect ? 'success' : 'danger'}>
                      {item.isCorrect ? `صحيحة • ${item.marks} د` : `خاطئة • ${item.marks} د`}
                    </Badge>
                  </div>

                  {item.imageUrl && (
                    <ZoomableImage
                      src={item.imageUrl}
                      alt={item.text || `صورة السؤال ${index + 1}`}
                      className="mt-3 max-h-[45vh] overflow-y-auto"
                    />
                  )}

                  <ul className="mt-4 space-y-2">
                    {item.options.map((option, optionIndex) => {
                      const isCorrect = optionIndex === item.correctIndex;
                      const isChosen = optionIndex === item.chosenIndex;
                      return (
                        <li
                          key={optionIndex}
                          className={cn(
                            'flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm',
                            isCorrect
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-100'
                              : isChosen
                                ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-100'
                                : 'border-line text-muted',
                          )}
                        >
                          {isCorrect ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                          ) : isChosen ? (
                            <XCircle className="h-4 w-4 shrink-0 text-red-500" aria-hidden />
                          ) : (
                            <Circle className="h-4 w-4 shrink-0 opacity-40" aria-hidden />
                          )}
                          <span className="font-medium">{option}</span>
                          {isChosen && <span className="ms-auto text-xs font-bold">إجابتك</span>}
                          {isCorrect && !isChosen && <span className="ms-auto text-xs font-bold">الإجابة الصحيحة</span>}
                        </li>
                      );
                    })}
                  </ul>

                  {item.chosenIndex === null && <p className="mt-3 text-xs font-semibold text-red-600 dark:text-red-400">لم تُجب على هذا السؤال.</p>}
                  {item.explanation && (
                    <p className="mt-3 rounded-xl bg-surface-2 p-3 text-xs leading-relaxed text-muted">
                      <strong className="text-fg">الشرح: </strong>
                      {item.explanation}
                    </p>
                  )}
                </Card>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
