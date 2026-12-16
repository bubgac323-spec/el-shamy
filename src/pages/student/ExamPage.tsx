import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ClipboardList,
  Lock,
  Play,
  Send,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  getAttempts,
  getExam,
  getExamProgress,
  getQuestions,
  startAttempt,
  submitAttempt,
} from '@/services/exams';
import { getLectureProgress } from '@/services/progress';
import { getMySubscriptions, isSubscriptionActive } from '@/services/subscriptions';
import { useAsync } from '@/hooks/useAsync';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { Alert, Badge, Button, ButtonLink, Card, ConfirmDialog, EmptyState, ErrorState, PageLoader, ProgressBar, ZoomableImage } from '@/components/ui';
import { cn, formatDateTime, formatDuration, formatNumber } from '@/lib/utils';
import { getErrorCode, getErrorMessage, isUnavailableError } from '@/lib/errors';

/**
 * سبب رفض بدء الامتحان من قواعد الأمان — برسالة عربية محددة.
 * لا نغيّر رسالة permission-denied العامة في lib/errors.ts (تعليمات المشروع)،
 * بل نضيف التفسير هنا في سياق الامتحان فقط.
 */
function examPermissionReason(exam: { minWatchPercent: number } | null): string {
  return (
    'لم نتمكن من بدء الامتحان. تأكد من:\n'
    + '• اشتراكك في الكورس سارٍ ولم ينتهِ.\n'
    + `• مشاهدة نسبة ${exam?.minWatchPercent ?? 50}% على الأقل من فيديو المحاضرة.\n`
    + '• ضبط ساعة الجهاز على الوقت الصحيح تلقائيًا.\n'
    + 'ولو استمرت المشكلة راسل المستر.'
  );
}
import { EXAM_SUBMIT_GRACE_MINUTES } from '@/lib/constants';
import type { Exam, ExamAttempt, ExamProgress, LectureProgress, Question } from '@/types/models';

interface ExamIntro {
  exam: Exam;
  progress: ExamProgress | null;
  attempts: ExamAttempt[];
  lectureProgress: LectureProgress | null;
  enrolled: boolean;
}

type Stage = 'intro' | 'taking';

const answersKey = (attemptId: string) => `el-shamy:exam-answers:${attemptId}`;

function readLocalAnswers(attemptId: string): Record<string, number> {
  try {
    const raw = localStorage.getItem(answersKey(attemptId));
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export default function ExamPage() {
  const { examId = '' } = useParams();
  const { profile } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [stage, setStage] = useState<Stage>('intro');
  const [starting, setStarting] = useState(false);
  const [attempt, setAttempt] = useState<ExamAttempt | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [current, setCurrent] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittedRef = useRef(false);

  const { data, loading, error, reload } = useAsync<ExamIntro | null>(async () => {
    if (!profile) throw new Error('سجّل الدخول أولاً.');
    // غير مشترك في الكورس أو الامتحان غير منشور → حالة فارغة ودّية بدل رسالة خطأ
    const exam = await getExam(examId).catch((err: unknown) => {
      if (isUnavailableError(err)) return null;
      throw err;
    });
    if (!exam || (!exam.published && profile.role !== 'admin')) return null;
    const [progress, attempts, lectureProgress, subscriptions] = await Promise.all([
      getExamProgress(profile.uid, exam.id),
      getAttempts(profile.uid, exam.id),
      getLectureProgress(profile.uid, exam.lectureId),
      getMySubscriptions(profile.uid),
    ]);
    const subscription = subscriptions.find((item) => item.courseId === exam.courseId) ?? null;
    return {
      exam,
      progress,
      attempts,
      lectureProgress,
      enrolled: profile.role === 'admin' || isSubscriptionActive(subscription),
    };
  }, [examId, profile?.uid, profile?.role]);

  useDocumentMeta({
    title: data ? data.exam.title : 'الامتحان',
    description: 'امتحان إلكتروني على منصة الشامي.',
    noIndex: true,
  });

  const begin = useCallback(async () => {
    if (!data || !profile) return;
    // حماية من امتحان منشور بلا أسئلة (البند 6): رسالة عربية بدل محاولة فارغة
    if (data.exam.questionCount === 0) {
      toast.error('الامتحان لم تُضَف أسئلته بعد. راسل المستر أو حاول لاحقاً.');
      return;
    }
    setStarting(true);
    try {
      const activeAttempt = await startAttempt(data.exam, profile.uid);
      const examQuestions = await getQuestions(data.exam.id);
      const local = readLocalAnswers(activeAttempt.id);
      setAttempt(activeAttempt);
      setQuestions(examQuestions);
      setAnswers({ ...activeAttempt.answers, ...local });
      setCurrent(0);
      submittedRef.current = false;
      setRemaining(Math.max(0, Math.ceil((activeAttempt.expiresAt.toMillis() - Date.now()) / 1000)));
      setStage('taking');
    } catch (err) {
      if (getErrorCode(err) === 'permission-denied') {
        toast.error(examPermissionReason(data?.exam ?? null));
      } else {
        toast.error(getErrorMessage(err, 'تعذّر بدء الامتحان.'));
      }
    } finally {
      setStarting(false);
    }
  }, [data, profile, toast]);

  const submit = useCallback(async () => {
    if (!attempt || submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    setConfirmSubmit(false);
    try {
      await submitAttempt(attempt.id, answers);
      try {
        localStorage.removeItem(answersKey(attempt.id));
      } catch {
        // تجاهل
      }
      // ننقل الطالب لصفحة النتيجة فوراً: تعرض «تم تسليم امتحانك» وتتحدث تلقائياً.
      // التصحيح تلقائي لكنه يعمل من لوحة المستر (لا Cloud Functions)، فلو اللوحة
      // مقفولة يستنى الطالب لحد ما تُفتح — لا نوعد بتصحيح فوري.
      navigate(`/exams/${attempt.examId}/result/${attempt.id}`, { replace: true });
    } catch (err) {
      submittedRef.current = false;
      setStage('taking');
      setSubmitting(false);
      toast.error(getErrorMessage(err, 'تعذّر تسليم الامتحان. تحقق من اتصالك وحاول مرة أخرى.'));
    }
  }, [attempt, answers, toast, navigate]);

  // المؤقت التنازلي
  useEffect(() => {
    if (stage !== 'taking' || !attempt) return;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((attempt.expiresAt.toMillis() - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds <= 0 && !submittedRef.current) void submit();
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [stage, attempt, submit]);

  // حفظ محلي للإجابات
  useEffect(() => {
    if (stage !== 'taking' || !attempt) return;
    try {
      localStorage.setItem(answersKey(attempt.id), JSON.stringify(answers));
    } catch {
      // تجاهل
    }
  }, [answers, attempt, stage]);

  // تحذير قبل مغادرة الصفحة أثناء الامتحان
  useEffect(() => {
    if (stage !== 'taking') return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [stage]);

  const answeredCount = useMemo(() => Object.keys(answers).length, [answers]);

  if (loading && !data) return <PageLoader label="جاري تحميل الامتحان..." />;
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
          icon={<ClipboardList className="h-7 w-7" aria-hidden />}
          title="الامتحان غير متاح"
          description="هذا الامتحان متاح لطلاب الكورس المشتركين فقط، أو قد يكون غير منشور حالياً."
          action={
            <ButtonLink to="/courses" variant="gold">
              تصفّح الكورسات
            </ButtonLink>
          }
        />
      </div>
    );
  }

  const { exam, progress, attempts, lectureProgress, enrolled } = data;
  // المحاولات المنتهية بدون تسليم لا تُحتسب في عدّاد الخادم، لكنها تستهلك محاولة من رصيد الطالب
  const highestAttempt = attempts.reduce((max, item) => Math.max(max, item.attemptNumber), 0);
  const attemptsUsed = Math.max(progress?.attemptsUsed ?? 0, highestAttempt);
  const attemptsLeft = Math.max(0, exam.attemptsAllowed - attemptsUsed);
  const watchedPercent = lectureProgress?.percent ?? 0;
  const watchUnlocked = watchedPercent >= exam.minWatchPercent;
  const inProgressAttempt = attempts.find(
    (item) => item.status === 'in_progress' && item.expiresAt.toMillis() + EXAM_SUBMIT_GRACE_MINUTES * 60_000 > Date.now(),
  );
  const gradedAttempts = attempts.filter((item) => item.status === 'graded');
  // استنفاد المحاولات: نفس قيمة «المحاولات المتبقية» المعروضة للطالب.
  // لو فيه محاولة جارية لسه في وقتها، الطالب يكمّلها بدل ما نحجبها عنه.
  const attemptsExhausted = attemptsLeft === 0 && !inProgressAttempt;
  // محاولة سُلّمت ولسه المستر ما صحّحهاش — القاعدة بتقفل بدء محاولة جديدة لحد ما تتصحّح.
  const pendingAttempt = attempts.find((item) => item.status === 'submitted');
  const canStart = enrolled && watchUnlocked && !pendingAttempt && (attemptsLeft > 0 || Boolean(inProgressAttempt));

  /* ───────────────────────────── شاشة الامتحان ───────────────────────────── */
  if (stage === 'taking' && attempt) {
    const question = questions[current];
    const answered = question ? answers[question.id] !== undefined : false;
    const lowTime = remaining <= 60;

    return (
      <div className="pb-20">
        <div className="sticky top-16 z-30 border-b border-line glass sm:top-20">
          <div className="container-app flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold">{exam.title}</p>
              <p className="text-xs text-muted">
                تمت الإجابة على {formatNumber(answeredCount)} من {formatNumber(questions.length)}
              </p>
            </div>
            <div
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-black tabular',
                lowTime ? 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300' : 'bg-surface-2 text-fg',
              )}
              role="timer"
              aria-live={lowTime ? 'assertive' : 'off'}
            >
              <Clock className="h-4 w-4" aria-hidden />
              <span dir="ltr">{formatDuration(remaining)}</span>
            </div>
          </div>
          <ProgressBar value={(answeredCount / Math.max(1, questions.length)) * 100} className="rounded-none" tone="navy" label="الإجابات" />
        </div>

        <div className="container-app mt-6 grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            {question ? (
              <Card className="p-5 sm:p-7">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="navy">
                    السؤال {formatNumber(current + 1)} من {formatNumber(questions.length)}
                  </Badge>
                  <Badge variant="gold">{question.marks} درجة</Badge>
                </div>
                {question.text && <h2 className="mt-4 text-base font-bold leading-relaxed sm:text-lg">{question.text}</h2>}
                {question.imageUrl && (
                  <ZoomableImage
                    src={question.imageUrl}
                    alt={question.text || `صورة السؤال ${formatNumber(current + 1)}`}
                    className="mt-4 max-h-[45vh] overflow-y-auto"
                  />
                )}

                <div className="mt-5 space-y-3" role="radiogroup" aria-label={question.text || `السؤال ${formatNumber(current + 1)}`}>
                  {question.options.map((option, index) => {
                    const selected = answers[question.id] === index;
                    return (
                      <button
                        key={index}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setAnswers((currentAnswers) => ({ ...currentAnswers, [question.id]: index }))}
                        className={cn(
                          'flex w-full items-center gap-3 rounded-2xl border p-4 text-start text-sm font-semibold transition-all sm:text-base',
                          selected
                            ? 'border-accent bg-gold-50 text-fg shadow-sm dark:bg-gold-500/10'
                            : 'border-line bg-surface text-fg hover:border-accent/50 hover:bg-surface-2',
                        )}
                      >
                        <span
                          className={cn(
                            'grid h-7 w-7 shrink-0 place-items-center rounded-full border text-xs font-bold',
                            selected ? 'border-accent bg-accent text-accent-fg' : 'border-line text-muted',
                          )}
                        >
                          {question.type === 'true_false' ? (index === 0 ? '✓' : '✕') : index + 1}
                        </span>
                        <span className="leading-relaxed">{option}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-4">
                  <Button
                    variant="outline"
                    onClick={() => setCurrent((value) => Math.max(0, value - 1))}
                    disabled={current === 0}
                    icon={<ChevronRight className="h-4 w-4" aria-hidden />}
                  >
                    السابق
                  </Button>
                  {current < questions.length - 1 ? (
                    <Button variant="primary" onClick={() => setCurrent((value) => value + 1)}>
                      التالي
                      <ChevronLeft className="h-4 w-4" aria-hidden />
                    </Button>
                  ) : (
                    <Button variant="gold" onClick={() => setConfirmSubmit(true)} icon={<Send className="h-4 w-4" aria-hidden />}>
                      تسليم الامتحان
                    </Button>
                  )}
                </div>
                {!answered && <p className="mt-3 text-center text-xs text-muted">لم تُجب على هذا السؤال بعد.</p>}
              </Card>
            ) : (
              <Alert variant="warning">لا توجد أسئلة في هذا الامتحان. تواصل مع إدارة المنصة.</Alert>
            )}
          </div>

          <aside className="lg:col-span-4">
            <Card className="p-5 lg:sticky lg:top-40">
              <h3 className="text-sm font-extrabold">خريطة الأسئلة</h3>
              <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-6">
                {questions.map((item, index) => {
                  const done = answers[item.id] !== undefined;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCurrent(index)}
                      className={cn(
                        'grid h-10 place-items-center rounded-xl border text-sm font-bold tabular transition-all',
                        index === current
                          ? 'border-accent bg-accent text-accent-fg'
                          : done
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200'
                            : 'border-line bg-surface text-muted hover:border-accent/50',
                      )}
                      aria-label={`السؤال ${formatNumber(index + 1)}${done ? ' (تمت الإجابة)' : ''}`}
                    >
                      {index + 1}
                    </button>
                  );
                })}
              </div>
              <Button variant="gold" fullWidth className="mt-5" onClick={() => setConfirmSubmit(true)} icon={<Send className="h-4 w-4" aria-hidden />}>
                تسليم الامتحان
              </Button>
              <p className="mt-3 text-center text-xs text-muted">
                {answeredCount === questions.length ? 'أجبت على جميع الأسئلة.' : `باقي ${formatNumber(questions.length - answeredCount)} سؤال بدون إجابة.`}
              </p>
            </Card>
          </aside>
        </div>

        <ConfirmDialog
          open={confirmSubmit}
          onClose={() => setConfirmSubmit(false)}
          onConfirm={() => void submit()}
          title="تسليم الامتحان؟"
          description={
            answeredCount === questions.length
              ? 'بعد التسليم لن تتمكن من تعديل إجاباتك. التصحيح تلقائي، والنتيجة بتظهر لك بعد التسليم أول ما المحاولة تتصحّح.'
              : `لديك ${formatNumber(questions.length - answeredCount)} سؤال بدون إجابة. هل تريد التسليم الآن؟`
          }
          confirmLabel="تسليم الآن"
          variant="gold"
          loading={submitting}
        />
      </div>
    );
  }

  /* ───────────────────────────── شاشة البداية ───────────────────────────── */
  return (
    <div className="container-app max-w-4xl py-8 sm:py-12">
      <Link to={`/courses/${exam.courseId}/lectures/${exam.lectureId}`} className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-fg">
        <ArrowRight className="h-4 w-4" aria-hidden />
        العودة للمحاضرة
      </Link>

      <Card className="mt-4 p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-navy-900 text-gold-300 dark:bg-navy-800">
            <ClipboardList className="h-7 w-7" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-black sm:text-2xl">{exam.title}</h1>
            {exam.description && <p className="mt-2 text-sm leading-relaxed text-muted">{exam.description}</p>}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl bg-surface-2 p-3 text-center">
            <p className="text-lg font-black tabular text-fg">{formatNumber(exam.questionCount)}</p>
            <p className="text-xs text-muted">سؤال</p>
          </div>
          <div className="rounded-2xl bg-surface-2 p-3 text-center">
            <p className="text-lg font-black tabular text-fg">{formatNumber(exam.durationMinutes)} د</p>
            <p className="text-xs text-muted">زمن الامتحان</p>
          </div>
          <div className="rounded-2xl bg-surface-2 p-3 text-center">
            <p className="text-lg font-black tabular text-fg">{exam.totalMarks}</p>
            <p className="text-xs text-muted">الدرجة الكلية</p>
          </div>
          <div className="rounded-2xl bg-surface-2 p-3 text-center">
            <p className="text-lg font-black tabular text-fg">
              {attemptsLeft} / {exam.attemptsAllowed}
            </p>
            <p className="text-xs text-muted">محاولات متبقية</p>
          </div>
        </div>

        <ul className="mt-6 space-y-2 text-sm text-muted">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-gold-600 dark:text-gold-300" aria-hidden />
            التصحيح تلقائي، والنتيجة بتظهر لك بعد التسليم أول ما المحاولة تتصحّح، ممكن تاخد دقايق.
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-gold-600 dark:text-gold-300" aria-hidden />
            يبدأ المؤقت عند الضغط على «ابدأ الامتحان» ويُسلَّم تلقائياً عند انتهائه.
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-gold-600 dark:text-gold-300" aria-hidden />
            كل إجابة صحيحة تضيف لك نقاطاً في ترتيب الكورس.
          </li>
        </ul>

        {!enrolled && (
          <Alert variant="error" className="mt-6" title="أنت غير مشترك في هذا الكورس">
            اشترك في الكورس لتتمكن من دخول الامتحانات.
            <div className="mt-3">
              <ButtonLink to={`/checkout/${exam.courseId}`} variant="gold" size="sm">
                اشترك الآن
              </ButtonLink>
            </div>
          </Alert>
        )}

        {enrolled && !attemptsExhausted && !watchUnlocked && (
          <div className="mt-6">
            <Alert variant="warning" title="الامتحان مقفول">
              يجب مشاهدة {exam.minWatchPercent}% على الأقل من فيديو المحاضرة قبل فتح الامتحان.
            </Alert>
            <ProgressBar value={watchedPercent} showLabel label="نسبة مشاهدتك للمحاضرة" className="mt-4" tone="navy" />
            <ButtonLink to={`/courses/${exam.courseId}/lectures/${exam.lectureId}`} variant="primary" className="mt-4" icon={<Play className="h-4 w-4" aria-hidden />}>
              أكمل مشاهدة المحاضرة
            </ButtonLink>
          </div>
        )}

        {enrolled && attemptsExhausted && (
          <Alert variant="info" className="mt-6" title="استنفدت محاولاتك">
            <p className="text-xs text-muted">لو محتاج محاولة إضافية كلم المستر</p>
          </Alert>
        )}

        {pendingAttempt && (
          <Alert variant="info" className="mt-6" title="محاولتك السابقة بانتظار تصحيح المستر">
            محاولتك السابقة بانتظار تصحيح المستر. أول ما تتصحح هتقدر تبدأ محاولة جديدة.
            <div className="mt-3">
              <ButtonLink to={`/exams/${exam.id}/result/${pendingAttempt.id}`} variant="outline" size="sm">
                متابعة حالة النتيجة
              </ButtonLink>
            </div>
          </Alert>
        )}

        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          {!attemptsExhausted && (
            <Button
              variant="gold"
              size="lg"
              onClick={() => void begin()}
              loading={starting}
              disabled={!canStart}
              icon={canStart ? <Play className="h-5 w-5" aria-hidden /> : <Lock className="h-5 w-5" aria-hidden />}
            >
              {pendingAttempt
                ? 'بانتظار تصحيح المستر'
                : inProgressAttempt
                  ? 'متابعة المحاولة الجارية'
                  : 'ابدأ الامتحان'}
            </Button>
          )}
          {progress && progress.attemptsUsed > 0 && (
            <span className="inline-flex items-center gap-2 text-sm text-muted">
              <Award className="h-4 w-4 text-gold-600 dark:text-gold-300" aria-hidden />
              أفضل نتيجة لك: <strong className="tabular text-fg">{Math.round(progress.bestScore)}%</strong>
            </span>
          )}
        </div>
      </Card>

      {gradedAttempts.length > 0 && (
        <Card className="mt-6 p-5 sm:p-6">
          <h2 className="text-base font-extrabold">محاولاتك السابقة</h2>
          <ul className="mt-4 space-y-2">
            {gradedAttempts.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4 py-3">
                <div className="flex items-center gap-3">
                  {item.passed ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden />
                  ) : (
                    <XCircle className="h-5 w-5 text-red-500" aria-hidden />
                  )}
                  <div>
                    <p className="text-sm font-bold">
                      المحاولة {item.attemptNumber} — <span className="tabular">{item.scorePercent}%</span>
                    </p>
                    <p className="text-xs text-muted">{formatDateTime(item.submittedAt)}</p>
                  </div>
                </div>
                <ButtonLink to={`/exams/${exam.id}/result/${item.id}`} variant="subtle" size="sm">
                  عرض النتيجة
                </ButtonLink>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {!loading && attempts.length === 0 && progress === null && (
        <p className="mt-6 flex items-center justify-center gap-2 text-center text-xs text-muted">
          <AlertCircle className="h-4 w-4" aria-hidden />
          لم تبدأ أي محاولة بعد.
        </p>
      )}
    </div>
  );
}
