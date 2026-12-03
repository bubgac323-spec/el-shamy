import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowDown, ArrowRight, ArrowUp, CheckCircle2, Edit3, HelpCircle, Plus, Trash2 } from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { deleteQuestion, getExam, getExamResults, getQuestionsWithKeys, reorderQuestions, saveQuestion, type QuestionInput } from '@/services/exams';
import { prepareQuestionImage } from '@/services/files';
import { ImageField } from '@/components/admin/AdminFields';
import { getUsersByIds } from '@/services/admin';
import { ADMIN_PAGE_SIZE } from '@/lib/constants';
import { questionSchema, type QuestionValues, arrayFieldError } from '@/lib/validation';
import { useAsync, useCursorPagination } from '@/hooks/useAsync';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { Badge, Button, ButtonLink, Card, ConfirmDialog, EmptyState, ErrorState, Field, Input, LoadingBlock, Modal, Pagination, Select, Tabs, Textarea } from '@/components/ui';
import { cn, formatDateTime } from '@/lib/utils';
import { getErrorMessage } from '@/lib/errors';
import type { AppUser, Exam, ExamAttempt, QuestionWithKey } from '@/types/models';


function QuestionModal({
  open,
  examId,
  question,
  nextOrder,
  onClose,
  onSaved,
}: {
  open: boolean;
  examId: string;
  question: QuestionWithKey | null;
  nextOrder: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<QuestionValues>({
    resolver: zodResolver(questionSchema),
    defaultValues: { text: '', imageUrl: '', type: 'mcq', options: ['', '', '', ''], correctIndex: 0, explanation: '', marks: 1 },
  });

  const type = watch('type');
  const options = watch('options');
  const correctIndex = watch('correctIndex');
  const imageUrl = watch('imageUrl') ?? '';
  const optionsError = arrayFieldError(errors.options);

  useEffect(() => {
    if (!open) return;
    if (question) {
      reset({
        text: question.text,
        imageUrl: question.imageUrl ?? '',
        type: question.type,
        options: question.options,
        correctIndex: question.correctIndex,
        explanation: question.explanation,
        marks: question.marks,
      });
    } else {
      reset({ text: '', imageUrl: '', type: 'mcq', options: ['', '', '', ''], correctIndex: 0, explanation: '', marks: 1 });
    }
  }, [open, question, reset]);

  const handleTypeChange = (value: 'mcq' | 'true_false') => {
    setValue('type', value, { shouldDirty: true });
    if (value === 'true_false') {
      setValue('options', ['صح', 'خطأ'], { shouldValidate: true });
      setValue('correctIndex', 0, { shouldValidate: true });
    } else if (options.length < 3) {
      setValue('options', ['', '', '', ''], { shouldValidate: true });
      setValue('correctIndex', 0, { shouldValidate: true });
    }
  };

  const onSubmit = async (values: QuestionValues) => {
    const input: QuestionInput = {
      id: question?.id,
      text: values.text,
      imageUrl: values.imageUrl || undefined,
      type: values.type,
      options: values.type === 'true_false' ? ['صح', 'خطأ'] : values.options.map((item) => item.trim()),
      correctIndex: values.correctIndex,
      explanation: values.explanation,
      marks: values.marks,
    };
    try {
      await saveQuestion(examId, input);
      toast.success(question ? 'تم تعديل السؤال.' : 'تم إضافة السؤال.');
      onSaved();
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر حفظ السؤال.'));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={question ? 'تعديل السؤال' : 'إضافة سؤال جديد'}
      description={`ترتيب السؤال: ${question ? question.order + 1 : nextOrder + 1}`}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
            إلغاء
          </Button>
          <Button variant="gold" onClick={handleSubmit(onSubmit)} loading={isSubmitting}>
            حفظ السؤال
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field
          label="نص السؤال"
          error={errors.text?.message}
          htmlFor="question-text"
          hint="السؤال لازم يكون نص و/أو صورة — ينفع سؤال بصورة فقط من غير نص."
        >
          <Textarea id="question-text" rows={3} invalid={Boolean(errors.text)} {...register('text')} />
        </Field>

        <ImageField
          label="صورة السؤال (اختيارية)"
          value={imageUrl}
          onChange={(url) => setValue('imageUrl', url, { shouldDirty: true, shouldValidate: true })}
          prepare={prepareQuestionImage}
          aspect="aspect-[4/3]"
          hint="تظهر فوق نص السؤال في الامتحان والمراجعة. تُصغَّر تلقائياً (بحد أقصى ~180 كيلوبايت) — بدون صور للاختيارات."
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="نوع السؤال" error={errors.type?.message} required htmlFor="question-type">
            <Select id="question-type" value={type} onChange={(event) => handleTypeChange(event.target.value as 'mcq' | 'true_false')}>
              <option value="mcq">اختيار من متعدد</option>
              <option value="true_false">صح / خطأ</option>
            </Select>
          </Field>
          <Field label="درجة السؤال" error={errors.marks?.message} required htmlFor="question-marks">
            <Input id="question-marks" type="number" min={1} max={20} dir="ltr" className="text-start" {...register('marks')} />
          </Field>
        </div>

        <div>
          <span className="label-base">الخيارات — حدّد الإجابة الصحيحة</span>
          <div className="space-y-2">
            {options.map((option, index) => (
              <div key={index} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setValue('correctIndex', index, { shouldValidate: true, shouldDirty: true })}
                  className={cn(
                    'grid h-9 w-9 shrink-0 place-items-center rounded-xl border transition-colors',
                    correctIndex === index ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-line text-muted hover:border-accent',
                  )}
                  aria-label={`تحديد الخيار ${index + 1} كإجابة صحيحة`}
                  aria-pressed={correctIndex === index}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden />
                </button>
                <Input
                  value={option}
                  disabled={type === 'true_false'}
                  placeholder={`الخيار ${index + 1}`}
                  onChange={(event) => {
                    const next = [...options];
                    next[index] = event.target.value;
                    setValue('options', next, { shouldValidate: true });
                  }}
                  aria-label={`الخيار ${index + 1}`}
                />
                {type === 'mcq' && options.length > 2 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="shrink-0 text-red-500"
                    onClick={() => {
                      const next = options.filter((_, itemIndex) => itemIndex !== index);
                      setValue('options', next, { shouldValidate: true });
                      if (correctIndex >= next.length) setValue('correctIndex', 0, { shouldValidate: true });
                    }}
                    aria-label="حذف الخيار"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </Button>
                )}
              </div>
            ))}
          </div>
          {type === 'mcq' && options.length < 6 && (
            <Button type="button" variant="subtle" size="sm" className="mt-2" onClick={() => setValue('options', [...options, ''], { shouldValidate: true })} icon={<Plus className="h-4 w-4" aria-hidden />}>
              إضافة خيار
            </Button>
          )}
          {optionsError && <p className="mt-1.5 text-xs font-medium text-red-600">{optionsError}</p>}
          {errors.correctIndex?.message && <p className="mt-1.5 text-xs font-medium text-red-600">{errors.correctIndex.message}</p>}
        </div>

        <Field label="شرح الإجابة (اختياري)" error={errors.explanation?.message} htmlFor="question-explanation" hint="يظهر للطالب بعد التسليم إذا كان خيار إظهار الإجابات مفعّلاً">
          <Textarea id="question-explanation" rows={2} invalid={Boolean(errors.explanation)} {...register('explanation')} />
        </Field>
      </form>
    </Modal>
  );
}

function ResultsTab({ exam }: { exam: Exam }) {
  const page = useCursorPagination<ExamAttempt>((cursor) => getExamResults(exam.id, cursor, ADMIN_PAGE_SIZE), [exam.id]);
  const [users, setUsers] = useState<Record<string, AppUser>>({});

  useEffect(() => {
    const uids = page.items.map((attempt) => attempt.uid);
    if (uids.length === 0) return;
    let active = true;
    void getUsersByIds(uids).then((map) => {
      if (active) setUsers((current) => ({ ...current, ...map }));
    });
    return () => {
      active = false;
    };
  }, [page.items]);

  if (page.loading && page.items.length === 0) return <LoadingBlock rows={3} />;
  if (page.error) return <ErrorState message={page.error} onRetry={page.reload} />;
  if (page.items.length === 0) return <EmptyState title="لا توجد نتائج بعد" description="ستظهر نتائج الطلاب فور تسليمهم للامتحان." />;

  return (
    <div>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-line bg-surface-2/60 text-xs text-muted">
              <tr>
                <th className="px-4 py-3 text-start font-bold">#</th>
                <th className="px-4 py-3 text-start font-bold">الطالب</th>
                <th className="px-4 py-3 text-start font-bold">المحاولة</th>
                <th className="px-4 py-3 text-start font-bold">الدرجة</th>
                <th className="px-4 py-3 text-start font-bold">النتيجة</th>
                <th className="px-4 py-3 text-start font-bold">التسليم</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {page.items.map((attempt, index) => (
                <tr key={attempt.id}>
                  <td className="px-4 py-3 tabular text-muted">{(page.pageNumber - 1) * ADMIN_PAGE_SIZE + index + 1}</td>
                  <td className="px-4 py-3">
                    <p className="font-bold">{users[attempt.uid]?.name ?? 'طالب'}</p>
                    <p className="text-xs text-muted" dir="ltr">
                      {users[attempt.uid]?.phone ?? ''}
                    </p>
                  </td>
                  <td className="px-4 py-3 tabular">{attempt.attemptNumber}</td>
                  <td className="px-4 py-3 font-black tabular">
                    {attempt.scorePercent}% <span className="text-xs font-normal text-muted">({attempt.earnedMarks}/{attempt.totalMarks})</span>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={attempt.passed ? 'success' : 'danger'}>{attempt.passed ? 'ناجح' : 'راسب'}</Badge>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted">{formatDateTime(attempt.submittedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Pagination pageNumber={page.pageNumber} hasPrev={page.hasPrev} hasNext={page.hasNext} onPrev={page.prev} onNext={page.next} loading={page.loading} />
    </div>
  );
}

export default function AdminExamQuestionsPage() {
  const { examId = '' } = useParams();
  const toast = useToast();
  const [tab, setTab] = useState<'questions' | 'results'>('questions');
  const [modal, setModal] = useState<{ open: boolean; question: QuestionWithKey | null }>({ open: false, question: null });
  const [deleting, setDeleting] = useState<QuestionWithKey | null>(null);
  const [busy, setBusy] = useState(false);

  const { data, loading, error, reload, setData } = useAsync(async () => {
    const exam = await getExam(examId);
    if (!exam) return null;
    const questions = await getQuestionsWithKeys(examId);
    return { exam, questions };
  }, [examId]);

  useDocumentMeta({ title: data ? `أسئلة ${data.exam.title}` : 'أسئلة الامتحان', description: 'إدارة أسئلة الامتحان ونتائجه.', noIndex: true });

  if (loading && !data) return <LoadingBlock rows={4} />;
  if (error) {
    return (
      <div className="space-y-4">
        <Link to="/admin/exams" className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-fg">
          <ArrowRight className="h-4 w-4" aria-hidden />
          الامتحانات
        </Link>
        <ErrorState message={error} onRetry={reload} />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="space-y-4">
        <Link to="/admin/exams" className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-fg">
          <ArrowRight className="h-4 w-4" aria-hidden />
          الامتحانات
        </Link>
        <EmptyState
          icon={<HelpCircle className="h-7 w-7" aria-hidden />}
          title="الامتحان غير موجود"
          description="ربما تم حذفه. اختر امتحاناً آخر من القائمة."
          action={
            <ButtonLink to="/admin/exams" variant="gold">
              قائمة الامتحانات
            </ButtonLink>
          }
        />
      </div>
    );
  }

  const { exam, questions } = data;

  const move = async (question: QuestionWithKey, direction: -1 | 1) => {
    const index = questions.findIndex((item) => item.id === question.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= questions.length) return;
    const next = [...questions];
    [next[index], next[target]] = [next[target], next[index]];
    const previous = data;
    setData({ ...data, questions: next });
    try {
      await reorderQuestions(examId, next.map((item) => item.id));
    } catch (err) {
      setData(previous);
      toast.error(getErrorMessage(err, 'تعذّر حفظ الترتيب.'));
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await deleteQuestion(examId, deleting.id);
      toast.success('تم حذف السؤال.');
      setDeleting(null);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err, 'تعذّر حذف السؤال.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/admin/exams" className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-fg">
            <ArrowRight className="h-4 w-4" aria-hidden />
            الامتحانات
          </Link>
          <h1 className="mt-2 text-2xl font-black">{exam.title}</h1>
          <p className="mt-1 text-sm text-muted">
            {questions.length} سؤال • {exam.totalMarks} درجة • {exam.durationMinutes} دقيقة • {exam.stats.submissions} تسليم
          </p>
        </div>
        <Button variant="gold" onClick={() => setModal({ open: true, question: null })} icon={<Plus className="h-4 w-4" aria-hidden />}>
          سؤال جديد
        </Button>
      </div>

      <Tabs
        items={[
          { value: 'questions', label: 'الأسئلة', count: questions.length, icon: <HelpCircle className="h-4 w-4" aria-hidden /> },
          { value: 'results', label: 'النتائج', count: exam.stats.submissions },
        ]}
        value={tab}
        onChange={(value) => setTab(value as 'questions' | 'results')}
      />

      {tab === 'questions' ? (
        questions.length === 0 ? (
          <EmptyState
            icon={<HelpCircle className="h-7 w-7" aria-hidden />}
            title="لا توجد أسئلة"
            description="أضف أسئلة اختيار من متعدد أو صح/خطأ. يظهر الامتحان للطلاب بعد إضافة سؤال واحد على الأقل."
            action={
              <Button variant="gold" onClick={() => setModal({ open: true, question: null })}>
                إضافة أول سؤال
              </Button>
            }
          />
        ) : (
          <ol className="space-y-3">
            {questions.map((question, index) => (
              <li key={question.id}>
                <Card className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="navy">سؤال {index + 1}</Badge>
                        <Badge variant="neutral">{question.type === 'mcq' ? 'اختيار من متعدد' : 'صح / خطأ'}</Badge>
                        <Badge variant="gold">{question.marks} درجة</Badge>
                      </div>
                      <p className="mt-3 text-sm font-bold leading-relaxed sm:text-base">{question.text}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button variant="ghost" size="sm" onClick={() => void move(question, -1)} disabled={index === 0} aria-label="تحريك لأعلى">
                        <ArrowUp className="h-4 w-4" aria-hidden />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => void move(question, 1)} disabled={index === questions.length - 1} aria-label="تحريك لأسفل">
                        <ArrowDown className="h-4 w-4" aria-hidden />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setModal({ open: true, question })} aria-label="تعديل السؤال">
                        <Edit3 className="h-4 w-4" aria-hidden />
                      </Button>
                      <Button variant="ghost" size="sm" className="text-red-500" onClick={() => setDeleting(question)} aria-label="حذف السؤال">
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </Button>
                    </div>
                  </div>

                  <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                    {question.options.map((option, optionIndex) => (
                      <li
                        key={optionIndex}
                        className={cn(
                          'flex items-center gap-2 rounded-xl border px-3 py-2 text-sm',
                          optionIndex === question.correctIndex
                            ? 'border-emerald-300 bg-emerald-50 font-bold text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-100'
                            : 'border-line text-muted',
                        )}
                      >
                        {optionIndex === question.correctIndex && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden />}
                        {option}
                      </li>
                    ))}
                  </ul>

                  {question.explanation && (
                    <p className="mt-3 rounded-xl bg-surface-2 p-3 text-xs leading-relaxed text-muted">
                      <strong className="text-fg">الشرح: </strong>
                      {question.explanation}
                    </p>
                  )}
                </Card>
              </li>
            ))}
          </ol>
        )
      ) : (
        <ResultsTab exam={exam} />
      )}

      {modal.open && (
        <QuestionModal
          open={modal.open}
          examId={examId}
          question={modal.question}
          nextOrder={questions.length}
          onClose={() => setModal({ open: false, question: null })}
          onSaved={reload}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => void handleDelete()}
        title="حذف السؤال؟"
        description="سيتم حذف السؤال ومفتاح إجابته. نتائج الطلاب السابقة لن تتأثر."
        confirmLabel="حذف"
        variant="danger"
        loading={busy}
      />
    </div>
  );
}
