import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ClipboardList, Edit3, Eye, EyeOff, HelpCircle, Plus, Trash2 } from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { createExam, deleteExamCascade, getAllExams, updateExam, type ExamInput } from '@/services/exams';
import { fetchCourseBundle, getAllCourses } from '@/services/courses';
import { examSchema, type ExamValues } from '@/lib/validation';
import { useAsync } from '@/hooks/useAsync';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { emitStatsRefresh } from '@/lib/events';
import { Badge, Button, ButtonLink, Card, ConfirmDialog, EmptyState, ErrorState, Field, Input, LoadingBlock, Modal, Select, Switch, Textarea } from '@/components/ui';
import { formatDateTime, formatNumber } from '@/lib/utils';
import { getErrorMessage } from '@/lib/errors';
import type { Course, Exam, Lecture } from '@/types/models';

function ExamModal({
  open,
  exam,
  courses,
  onClose,
  onSaved,
}: {
  open: boolean;
  exam: Exam | null;
  courses: Course[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [lectures, setLectures] = useState<Lecture[]>([]);
  const [loadingLectures, setLoadingLectures] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ExamValues>({
    resolver: zodResolver(examSchema),
    defaultValues: {
      courseId: '',
      lectureId: '',
      title: '',
      description: '',
      durationMinutes: 15,
      attemptsAllowed: 1,
      minWatchPercent: 50,
      passPercent: 50,
      revealMode: 'after_last',
      // يبدأ غير منشور: لا يمكن نشر امتحان بلا أسئلة (البند 6)
      published: false,
    },
  });

  const courseId = watch('courseId');
  const published = watch('published');

  useEffect(() => {
    if (!open) return;
    if (exam) {
      reset({
        courseId: exam.courseId,
        lectureId: exam.lectureId,
        title: exam.title,
        description: exam.description,
        durationMinutes: exam.durationMinutes,
        attemptsAllowed: exam.attemptsAllowed,
        minWatchPercent: exam.minWatchPercent,
        passPercent: exam.passPercent,
        // القيمة الافتراضية after_last لو الامتحان قديم ومفيهوش revealMode
        revealMode: exam.revealMode ?? 'after_last',
        published: exam.published,
      });
    } else {
      reset({
        courseId: courses[0]?.id ?? '',
        lectureId: '',
        title: '',
        description: '',
        durationMinutes: 15,
        attemptsAllowed: 1,
        minWatchPercent: 50,
        passPercent: 50,
        revealMode: 'after_last',
        published: false,
      });
    }
  }, [open, exam, courses, reset]);

  useEffect(() => {
    if (!open || !courseId) return;
    let active = true;
    setLoadingLectures(true);
    void fetchCourseBundle(courseId)
      .then((bundle) => {
        if (!active) return;
        const list = bundle?.lectures ?? [];
        setLectures(list);
        setValue('lectureId', list.some((lecture) => lecture.id === exam?.lectureId) ? (exam?.lectureId ?? '') : (list[0]?.id ?? ''));
      })
      .finally(() => {
        if (active) setLoadingLectures(false);
      });
    return () => {
      active = false;
    };
  }, [open, courseId, exam?.lectureId, setValue]);

  const onSubmit = async (values: ExamValues) => {
    try {
      // لا يُنشر امتحان بلا أسئلة: لو المستر فعّل «منشور» قبل إضافة الأسئلة نمنعه هنا.
      // (الفحص في الواجهة فقط — لا نضعه داخل updateExam حتى لا يُعطّل الحفظ العادي.)
      const questionCount = exam?.questionCount ?? 0;
      if (values.published && questionCount === 0) {
        toast.error('لا يمكن نشر امتحان بدون أسئلة. أضف سؤالاً واحداً على الأقل ثم انشره.');
        setValue('published', false, { shouldDirty: true });
        return;
      }
      // revealAnswers يبقى للتوافق فقط ومش بيتحكم في أي حاجة — بيتحفظ = after_first أو false
      const payload = { ...values, revealAnswers: values.revealMode === 'after_first' };
      if (exam) {
        const { courseId: _courseId, lectureId: _lectureId, ...patch } = payload;
        await updateExam(exam.id, patch);
        toast.success('تم تعديل الامتحان.');
      } else {
        const input: ExamInput = payload;
        await createExam(input);
        toast.success('تم إنشاء الامتحان. أضف الأسئلة الآن.');
      }
      emitStatsRefresh();
      onSaved();
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر حفظ الامتحان.'));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={exam ? 'تعديل الامتحان' : 'إنشاء امتحان جديد'}
      description="امتحان واحد لكل محاضرة — اختر الكورس ثم المحاضرة."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
            إلغاء
          </Button>
          <Button variant="gold" onClick={handleSubmit(onSubmit)} loading={isSubmitting}>
            {exam ? 'حفظ التعديلات' : 'إنشاء الامتحان'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="الكورس" error={errors.courseId?.message} required htmlFor="exam-course">
            <Select id="exam-course" disabled={Boolean(exam)} {...register('courseId')}>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="المحاضرة" error={errors.lectureId?.message} required htmlFor="exam-lecture" hint={loadingLectures ? 'جاري تحميل المحاضرات...' : undefined}>
            <Select id="exam-lecture" disabled={Boolean(exam) || loadingLectures} {...register('lectureId')}>
              {lectures.length === 0 && <option value="">لا توجد محاضرات</option>}
              {lectures.map((lecture) => (
                <option key={lecture.id} value={lecture.id}>
                  {lecture.title}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label="عنوان الامتحان" error={errors.title?.message} required htmlFor="exam-title">
          <Input id="exam-title" placeholder="مثال: امتحان المحاضرة الأولى" invalid={Boolean(errors.title)} {...register('title')} />
        </Field>
        <Field label="وصف مختصر" error={errors.description?.message} htmlFor="exam-description">
          <Textarea id="exam-description" rows={2} invalid={Boolean(errors.description)} {...register('description')} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="المدة (دقيقة)" error={errors.durationMinutes?.message} required htmlFor="exam-duration">
            <Input id="exam-duration" type="number" min={1} max={180} dir="ltr" className="text-start" {...register('durationMinutes')} />
          </Field>
          <Field label="عدد المحاولات" error={errors.attemptsAllowed?.message} required htmlFor="exam-attempts">
            <Input id="exam-attempts" type="number" min={1} max={10} dir="ltr" className="text-start" {...register('attemptsAllowed')} />
          </Field>
          <Field label="أقل نسبة مشاهدة (%)" error={errors.minWatchPercent?.message} required htmlFor="exam-watch">
            <Input id="exam-watch" type="number" min={0} max={100} dir="ltr" className="text-start" {...register('minWatchPercent')} />
          </Field>
          <Field label="درجة النجاح (%)" error={errors.passPercent?.message} required htmlFor="exam-pass">
            <Input id="exam-pass" type="number" min={1} max={100} dir="ltr" className="text-start" {...register('passPercent')} />
          </Field>
        </div>

        <Field
          label="إظهار الإجابات الصحيحة"
          htmlFor="exam-reveal-mode"
          hint="الإجابات بتظهر في صفحة النتيجة بعد التصحيح — الشروح بتظهر معاها."
        >
          <Select id="exam-reveal-mode" {...register('revealMode')}>
            <option value="after_last">بعد آخر محاولة مسموحة (موصى به)</option>
            <option value="after_first">بعد أول محاولة مصحّحة</option>
          </Select>
        </Field>
        <Switch
          checked={published}
          onChange={(value) => setValue('published', value, { shouldDirty: true })}
          label="منشور"
          description="عند الإيقاف لا يظهر الامتحان للطلاب. لا يمكن النشر قبل إضافة سؤال واحد على الأقل."
        />
      </form>
    </Modal>
  );
}

export default function AdminExamsPage() {
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(async () => {
    const [exams, courses] = await Promise.all([getAllExams(), getAllCourses()]);
    return { exams, courses };
  }, []);
  const [courseFilter, setCourseFilter] = useState('all');
  const [modal, setModal] = useState<{ open: boolean; exam: Exam | null }>({ open: false, exam: null });
  const [deleting, setDeleting] = useState<Exam | null>(null);
  const [busy, setBusy] = useState(false);

  useDocumentMeta({ title: 'إدارة الامتحانات', description: 'إنشاء الامتحانات والأسئلة.', noIndex: true });

  const courseTitle = useMemo(() => {
    const map = new Map<string, string>();
    for (const course of data?.courses ?? []) map.set(course.id, course.title);
    return map;
  }, [data?.courses]);

  const filtered = (data?.exams ?? []).filter((exam) => courseFilter === 'all' || exam.courseId === courseFilter);

  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await deleteExamCascade(deleting.id);
      toast.success('تم حذف الامتحان.');
      setDeleting(null);
      emitStatsRefresh();
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err, 'تعذّر حذف الامتحان.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">الامتحانات</h1>
          <p className="mt-1 text-sm text-muted">أنشئ امتحاناً لكل محاضرة وأضف أسئلته من صفحة الأسئلة.</p>
        </div>
        <Button variant="gold" onClick={() => setModal({ open: true, exam: null })} disabled={!data || data.courses.length === 0} icon={<Plus className="h-4 w-4" aria-hidden />}>
          امتحان جديد
        </Button>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && !data ? (
        <LoadingBlock rows={3} />
      ) : !data || data.exams.length === 0 ? (
        <EmptyState icon={<ClipboardList className="h-7 w-7" aria-hidden />} title="لا توجد امتحانات" description="أنشئ أول امتحان واختر المحاضرة المرتبطة به." />
      ) : (
        <>
          <div className="max-w-xs">
            <Select value={courseFilter} onChange={(event) => setCourseFilter(event.target.value)} aria-label="تصفية حسب الكورس">
              <option value="all">كل الكورسات</option>
              {data.courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </Select>
          </div>

          {filtered.length === 0 ? (
            <EmptyState title="لا توجد امتحانات لهذا الكورس" description="اختر كورساً آخر أو أنشئ امتحاناً جديداً." />
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {filtered.map((exam) => (
                <Card key={exam.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-muted">{courseTitle.get(exam.courseId) ?? 'كورس غير معروف'}</p>
                      <h2 className="mt-1 truncate text-base font-extrabold">{exam.title}</h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={exam.published ? 'success' : 'neutral'}>
                        {exam.published ? (
                          <>
                            <Eye className="h-3 w-3" aria-hidden /> منشور
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3 w-3" aria-hidden /> مسودة
                          </>
                        )}
                      </Badge>
                      {exam.published && exam.questionCount === 0 && (
                        <Badge variant="danger">منشور بدون أسئلة</Badge>
                      )}
                    </div>
                  </div>

                  {exam.published && exam.questionCount === 0 && (
                    <p className="mt-3 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300">
                      هذا الامتحان منشور بدون أي سؤال، فلن يستطيع الطالب أن يحلّه. أضف سؤالاً واحداً على الأقل من «الأسئلة والنتائج»، أو حوّله إلى مسودة.
                    </p>
                  )}

                  <dl className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                    <div className="rounded-xl bg-surface-2 p-2.5">
                      <dt className="text-muted">الأسئلة</dt>
                      <dd className="mt-0.5 text-sm font-black tabular">{formatNumber(exam.questionCount)}</dd>
                    </div>
                    <div className="rounded-xl bg-surface-2 p-2.5">
                      <dt className="text-muted">المدة</dt>
                      <dd className="mt-0.5 text-sm font-black tabular">{formatNumber(exam.durationMinutes)} د</dd>
                    </div>
                    <div className="rounded-xl bg-surface-2 p-2.5">
                      <dt className="text-muted">المحاولات</dt>
                      <dd className="mt-0.5 text-sm font-black tabular">{formatNumber(exam.attemptsAllowed)}</dd>
                    </div>
                    <div className="rounded-xl bg-surface-2 p-2.5">
                      <dt className="text-muted">متوسط الدرجات</dt>
                      <dd className="mt-0.5 text-sm font-black tabular">{exam.stats.submissions > 0 ? `${formatNumber(exam.stats.avgScore)}%` : '—'}</dd>
                    </div>
                  </dl>

                  <p className="mt-3 text-xs text-muted">
                    يُفتح بعد مشاهدة {formatNumber(exam.minWatchPercent)}% من المحاضرة • النجاح من {formatNumber(exam.passPercent)}% • آخر تحديث {formatDateTime(exam.updatedAt)}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                    <ButtonLink to={`/admin/exams/${exam.id}`} variant="gold" size="sm" icon={<HelpCircle className="h-4 w-4" aria-hidden />}>
                      الأسئلة والنتائج
                    </ButtonLink>
                    <Button variant="subtle" size="sm" onClick={() => setModal({ open: true, exam })} icon={<Edit3 className="h-4 w-4" aria-hidden />}>
                      تعديل
                    </Button>
                    <Button variant="ghost" size="sm" className="text-red-600" onClick={() => setDeleting(exam)} icon={<Trash2 className="h-4 w-4" aria-hidden />}>
                      حذف
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {!loading && data && data.exams.length === 0 && (
        <p className="text-xs text-muted">
          ملاحظة: يجب إضافة محاضرات للكورس أولاً من <Link to="/admin/courses" className="font-bold underline">صفحة الكورسات</Link>.
        </p>
      )}

      {modal.open && data && (
        <ExamModal open={modal.open} exam={modal.exam} courses={data.courses} onClose={() => setModal({ open: false, exam: null })} onSaved={reload} />
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => void handleDelete()}
        title="حذف الامتحان؟"
        description={`سيتم حذف «${deleting?.title ?? ''}» بجميع أسئلته. نتائج الطلاب السابقة ستبقى محفوظة.`}
        confirmLabel="حذف"
        variant="danger"
        loading={busy}
      />
    </div>
  );
}
