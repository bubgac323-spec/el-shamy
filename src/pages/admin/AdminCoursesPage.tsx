import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { BookOpen, Edit3, Eye, EyeOff, Layers, Plus, Trash2 } from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { createCourse, deleteCourse, getAllCourses, updateCourse, type CourseInput } from '@/services/courses';
import { GRADES, GRADE_LABEL, SUBSCRIPTION_LABEL } from '@/lib/constants';
import { courseSchema, type CourseValues, arrayFieldError } from '@/lib/validation';
import { useAsync } from '@/hooks/useAsync';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { emitStatsRefresh } from '@/lib/events';
import { Badge, Button, ButtonLink, Card, ConfirmDialog, EmptyState, ErrorState, Field, Input, LoadingBlock, Modal, Select, Switch, Textarea } from '@/components/ui';
import { ImageField, StringListField, UnlistedNotice } from '@/components/admin/AdminFields';
import { courseImageUrl, formatCurrency, formatLectures, formatSections } from '@/lib/utils';
import { getErrorMessage } from '@/lib/errors';
import type { Course } from '@/types/models';

const DEFAULT_VALUES: CourseValues = {
  title: '',
  subtitle: '',
  description: '',
  grade: 'third',
  price: 0,
  imageUrl: '',
  subscriptionType: 'monthly',
  durationMonths: 1,
  features: [],
  published: true,
  order: 0,
  firstLectureTitle: '',
  firstLectureVideo: '',
};

function CourseFormModal({
  open,
  course,
  nextOrder,
  onClose,
  onSaved,
}: {
  open: boolean;
  course: Course | null;
  nextOrder: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CourseValues>({
    resolver: zodResolver(courseSchema),
    defaultValues: course
      ? {
          title: course.title,
          subtitle: course.subtitle,
          description: course.description,
          grade: course.grade,
          price: course.price,
          imageUrl: course.imageUrl,
          subscriptionType: course.subscriptionType,
          durationMonths: course.durationMonths,
          features: course.features,
          published: course.published,
          order: course.order,
          firstLectureTitle: '',
          firstLectureVideo: '',
        }
      : { ...DEFAULT_VALUES, order: nextOrder },
  });

  const subscriptionType = watch('subscriptionType');
  const features = watch('features');
  const imageUrl = watch('imageUrl');
  const published = watch('published');

  const onSubmit = async (values: CourseValues) => {
    const input: CourseInput = {
      ...values,
      durationMonths: values.subscriptionType === 'monthly' ? 1 : values.durationMonths,
      features: values.features.map((item) => item.trim()).filter(Boolean),
    };
    try {
      if (course) {
        await updateCourse(course.id, input);
        toast.success('تم حفظ تعديلات الكورس.');
      } else {
        await createCourse(input);
        toast.success('تم إنشاء الكورس.');
      }
      emitStatsRefresh();
      onSaved();
      onClose();
      reset(DEFAULT_VALUES);
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر حفظ الكورس.'));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={course ? 'تعديل الكورس' : 'إضافة كورس جديد'}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
            إلغاء
          </Button>
          <Button variant="gold" onClick={handleSubmit(onSubmit)} loading={isSubmitting}>
            {course ? 'حفظ التعديلات' : 'إنشاء الكورس'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field label="عنوان الكورس" error={errors.title?.message} required htmlFor="course-title">
          <Input id="course-title" invalid={Boolean(errors.title)} {...register('title')} />
        </Field>
        <Field label="عنوان فرعي مختصر" error={errors.subtitle?.message} htmlFor="course-subtitle">
          <Input id="course-subtitle" invalid={Boolean(errors.subtitle)} {...register('subtitle')} />
        </Field>
        <Field label="وصف الكورس" error={errors.description?.message} htmlFor="course-description" hint="اختياري — يظهر في صفحة تفاصيل الكورس">
          <Textarea id="course-description" rows={4} invalid={Boolean(errors.description)} {...register('description')} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="الصف الدراسي" error={errors.grade?.message} required htmlFor="course-grade">
            <Select id="course-grade" {...register('grade')}>
              <option value="all">كل الصفوف</option>
              {GRADES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="السعر (ج.م)" error={errors.price?.message} required htmlFor="course-price">
            <Input id="course-price" type="number" min={0} dir="ltr" className="text-start" invalid={Boolean(errors.price)} {...register('price')} />
          </Field>
          <Field label="ترتيب العرض" error={errors.order?.message} required htmlFor="course-order">
            <Input id="course-order" type="number" min={0} dir="ltr" className="text-start" invalid={Boolean(errors.order)} {...register('order')} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="نوع الاشتراك" error={errors.subscriptionType?.message} required htmlFor="course-sub-type">
            <Select id="course-sub-type" {...register('subscriptionType')}>
              {Object.entries(SUBSCRIPTION_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          {subscriptionType !== 'monthly' && (
            <Field
              label="مدة الاشتراك بالشهور"
              error={errors.durationMonths?.message}
              required
              htmlFor="course-duration"
              hint={subscriptionType === 'term' ? 'الترم عادةً 4 شهور' : 'العام الدراسي عادةً 9 شهور'}
            >
              <Input id="course-duration" type="number" min={1} max={24} dir="ltr" className="text-start" invalid={Boolean(errors.durationMonths)} {...register('durationMonths')} />
            </Field>
          )}
        </div>

        <ImageField
          label="صورة الكورس"
          value={imageUrl}
          onChange={(url) => setValue('imageUrl', url, { shouldValidate: true })}
          error={errors.imageUrl?.message}
          hint="اختياري — بدون صورة تُستخدم صورة غلاف افتراضية"
        />

        <StringListField
          label="مميزات الكورس (اختياري)"
          values={features}
          onChange={(next) => setValue('features', next, { shouldValidate: true })}
          error={arrayFieldError(errors.features)}
          placeholder="مثال: امتحان بعد كل محاضرة"
        />

        {!course && (
          <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
            <p className="text-sm font-extrabold">أول محاضرة (اختياري)</p>
            <p className="mt-0.5 text-xs text-muted">
              أضف رابط فيديو يوتيوب ليُنشأ أول قسم وأول محاضرة تلقائياً — بدون رفع أي ملفات. يمكنك إضافة باقي المحاضرات لاحقاً.
            </p>
            <UnlistedNotice className="mt-3" />
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="عنوان المحاضرة" error={errors.firstLectureTitle?.message} htmlFor="course-lecture-title">
                <Input id="course-lecture-title" placeholder="مثال: المحاضرة الأولى" invalid={Boolean(errors.firstLectureTitle)} {...register('firstLectureTitle')} />
              </Field>
              <Field
                label="رابط فيديو يوتيوب"
                error={errors.firstLectureVideo?.message}
                htmlFor="course-lecture-video"
                hint="يقبل أي رابط يوتيوب (watch أو youtu.be أو embed أو shorts) — ومسموحاً بالتضمين"
              >
                <Input
                  id="course-lecture-video"
                  dir="ltr"
                  className="text-start"
                  placeholder="https://www.youtube.com/watch?v=..."
                  invalid={Boolean(errors.firstLectureVideo)}
                  {...register('firstLectureVideo')}
                />
              </Field>
            </div>
          </div>
        )}

        <Switch
          checked={published}
          onChange={(value) => setValue('published', value)}
          label="منشور للطلاب"
          description="عند الإيقاف يظهر الكورس لك فقط في لوحة التحكم."
        />
      </form>
    </Modal>
  );
}

export default function AdminCoursesPage() {
  const toast = useToast();
  const { data: courses, loading, error, reload } = useAsync(getAllCourses, []);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Course | null>(null);
  const [deleting, setDeleting] = useState<Course | null>(null);
  const [busy, setBusy] = useState(false);

  useDocumentMeta({ title: 'إدارة الكورسات', description: 'إضافة وتعديل الكورسات.', noIndex: true });

  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await deleteCourse(deleting.id);
      toast.success('تم حذف الكورس.');
      setDeleting(null);
      emitStatsRefresh();
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err, 'تعذّر حذف الكورس.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">الكورسات</h1>
          <p className="mt-1 text-sm text-muted">أضف الكورسات وعدّلها، ثم انتقل لإدارة الأقسام والمحاضرات.</p>
        </div>
        <Button
          variant="gold"
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
          icon={<Plus className="h-4 w-4" aria-hidden />}
        >
          كورس جديد
        </Button>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && !courses ? (
        <LoadingBlock rows={3} />
      ) : !courses || courses.length === 0 ? (
        <EmptyState icon={<BookOpen className="h-7 w-7" aria-hidden />} title="لا توجد كورسات" description="ابدأ بإضافة أول كورس." />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {courses.map((course) => (
            <Card key={course.id} className="flex flex-col gap-4 p-4 sm:flex-row">
              <img src={courseImageUrl(course.imageUrl)} alt={course.title} className="aspect-[16/9] w-full shrink-0 rounded-xl object-cover sm:w-44" loading="lazy" />
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="navy">{GRADE_LABEL[course.grade]}</Badge>
                  <Badge variant={course.published ? 'success' : 'neutral'}>
                    {course.published ? (
                      <>
                        <Eye className="h-3 w-3" aria-hidden /> منشور
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3 w-3" aria-hidden /> مسودة
                      </>
                    )}
                  </Badge>
                </div>
                <h2 className="mt-2 truncate text-base font-extrabold">{course.title}</h2>
                <p className="mt-0.5 text-xs text-muted">
                  {formatCurrency(course.price)} • {SUBSCRIPTION_LABEL[course.subscriptionType]} • {formatSections(course.sectionsCount)} • {formatLectures(course.lecturesCount)}
                </p>
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
                  <ButtonLink to={`/admin/courses/${course.id}`} variant="gold" size="sm" icon={<Layers className="h-4 w-4" aria-hidden />}>
                    الأقسام والمحاضرات
                  </ButtonLink>
                  <Button
                    variant="subtle"
                    size="sm"
                    onClick={() => {
                      setEditing(course);
                      setModalOpen(true);
                    }}
                    icon={<Edit3 className="h-4 w-4" aria-hidden />}
                  >
                    تعديل
                  </Button>
                  <Button variant="ghost" size="sm" className="text-red-600" onClick={() => setDeleting(course)} icon={<Trash2 className="h-4 w-4" aria-hidden />}>
                    حذف
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {modalOpen && (
        <CourseFormModal
          open={modalOpen}
          course={editing}
          nextOrder={courses?.length ?? 0}
          onClose={() => {
            setModalOpen(false);
            setEditing(null);
          }}
          onSaved={reload}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => void handleDelete()}
        title="حذف الكورس؟"
        description={`سيتم حذف «${deleting?.title ?? ''}» بجميع أقسامه ومحاضراته وامتحاناته. لا يمكن التراجع عن هذا الإجراء.`}
        confirmLabel="حذف نهائي"
        variant="danger"
        loading={busy}
      />

      <p className="text-xs text-muted">
        نصيحة: بعد إضافة المحاضرات راجع ترتيبها من صفحة <Link to="/admin/courses" className="font-bold underline">الأقسام والمحاضرات</Link>.
      </p>
    </div>
  );
}
