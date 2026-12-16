import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  FileText,
  Lock,
  PlayCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { fetchCourseBundle, getCourseBundle, getLectureSecret, getLectureSecrets } from '@/services/courses';
import { getMySubscriptionsFromServer, isSubscriptionActive, subscriptionDurationLabel } from '@/services/subscriptions';
import { getPublishedExamsByCourse } from '@/services/exams';
import { getMyCourseProgress } from '@/services/progress';
import { CourseCompletionBar } from '@/components/student/CourseCompletionBar';
import { useAsync } from '@/hooks/useAsync';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { Alert, Badge, Button, ButtonLink, EmptyState, ErrorState, PageLoader, Skeleton } from '@/components/ui';
import { GRADE_SHORT_LABEL } from '@/lib/constants';
import { courseImageUrl, formatCurrency, formatDate, formatLectures, formatSections, formatVideoDuration, isFreeCourse } from '@/lib/utils';
import { isUnavailableError } from '@/lib/errors';
import type { Course, CourseProgress, CourseSection, Exam, Lecture, Subscription } from '@/types/models';

interface CourseData {
  course: Course;
  sections: CourseSection[];
  lectures: Lecture[];
  exams: Exam[];
  /**
   * عدد الامتحانات المنشورة للكورس كما يراه الزائر.
   * القواعد تمنع الزائر من قراءة مجموعة exams، فبنعدّه من `hasExam` على المحاضرات
   * (نفس المصدر اللي بيظهر بيه شارة «امتحان» في قائمة المحاضرات) — ولو المستخدم
   * مسجّل ومشترك بنستخدم العدد الحقيقي من مجموعة exams.
   */
  examsCount: number;
  subscription: Subscription | null;
  /** معرّفات الفيديو المتاحة للطالب (مشترك أو محاضرة معاينة) */
  availableVideoIds: string[];
  /** تقدّم الطالب في الكورس (للمشترك فقط) — completedLectures ÷ عدد المحاضرات */
  progress: CourseProgress | null;
}

export default function CourseDetailPage() {
  const { courseId = '' } = useParams();
  const { user, profile, loading: authLoading, profileError } = useAuth();
  // الحساب مسجّل وملفه لسه بيوصل؟ نستنى قبل ما نجيب حاجة — الجلب من غير طالب بيضيّع قراءات
  const profilePending = Boolean(user) && !profile && !profileError;
  const navigate = useNavigate();

  const { data, loading, error, reload } = useAsync<CourseData | null>(async () => {
    const isAdmin = profile?.role === 'admin';
    const [bundle, exams, subscriptions] = await Promise.all([
      // كورس غير منشور أو غير موجود → حالة فارغة ودّية بدل رسالة خطأ
      (isAdmin ? fetchCourseBundle(courseId) : getCourseBundle(courseId)).catch((err: unknown) => {
        if (isUnavailableError(err)) return null;
        throw err;
      }),
      profile ? getPublishedExamsByCourse(courseId).catch(() => [] as Exam[]) : Promise.resolve<Exam[]>([]),
      // من السيرفر مباشرة: قرار «مشترك / اشترك» مايتبنيش على كاش فاضي
      profile ? getMySubscriptionsFromServer(profile.uid) : Promise.resolve<Subscription[]>([]),
    ]);
    if (!bundle) return null;

    const subscription = subscriptions.find((item) => item.courseId === courseId) ?? null;
    const enrolled = isAdmin || isSubscriptionActive(subscription);

    let availableVideoIds: string[] = [];
    if (enrolled) {
      const secrets = await getLectureSecrets(bundle.lectures.map((lecture) => lecture.id));
      availableVideoIds = Object.keys(secrets);
    } else {
      const previews = bundle.lectures.filter((lecture) => lecture.isPreview);
      const secrets = await Promise.all(
        previews.map((lecture) => getLectureSecret(lecture.id).catch(() => null)),
      );
      availableVideoIds = secrets.filter((secret): secret is NonNullable<typeof secret> => Boolean(secret)).map((secret) => secret.lectureId);
    }

    // تقدّم الكورس للطالب المشترك فقط — لوحة الطالب وصفحة الكورس، مش الكتالوج العام
    let progress: CourseProgress | null = null;
    if (profile && !isAdmin && isSubscriptionActive(subscription)) {
      const list = await getMyCourseProgress(profile.uid);
      progress = list.find((item) => item.courseId === bundle.course.id) ?? null;
    }

    // عدد الامتحانات: العدد الحقيقي من exams للمشترك/الأدمن، وإلا من شارة hasExam على المحاضرات
    const examsCount = exams.length > 0 ? exams.length : bundle.lectures.filter((lecture) => lecture.hasExam).length;

    return {
      course: bundle.course,
      sections: bundle.sections,
      lectures: bundle.lectures,
      exams,
      examsCount,
      subscription,
      availableVideoIds,
      progress,
    };
  }, [courseId, profile?.uid, profile?.role], !authLoading && !profilePending);

  useDocumentMeta({
    title: data ? data.course.title : 'تفاصيل الكورس',
    description: data?.course.subtitle || data?.course.description || 'تفاصيل الكورس على منصة الشامي.',
    image: data ? courseImageUrl(data.course.imageUrl) : undefined,
  });

  const examByLecture = useMemo(() => {
    const map = new Map<string, Exam>();
    for (const exam of data?.exams ?? []) map.set(exam.lectureId, exam);
    return map;
  }, [data?.exams]);

  // ممنوع نعرض «اشترك الآن» لطالب مشترك: لحد ما نعرف مين الطالب ونجيب اشتراكه، نعرض تحميل بس
  // الحساب مسجّل بس ملفه لسه بيوصل؟ نستنى. ممنوع نعرض «اشترك الآن» أو «للمشتركين» قبل ما نعرف الاشتراك
  // أي تحميل جاري (حتى لو فيه بيانات قديمة) = شاشة تحميل. القرار «مشترك / اشترك» مايظهرش غير بعد وصول الرد الحقيقي
  if (authLoading || profilePending || loading) return <PageLoader label="جاري تحميل تفاصيل الكورس..." />;
  if (error) {
    return (
      <div className="container-app py-12">
        <ErrorState message={error} onRetry={reload} />
        <div className="mt-4 text-center">
          <ButtonLink to="/courses" variant="outline">
            العودة للكورسات
          </ButtonLink>
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="container-app py-12">
        <EmptyState
          icon={<BookOpen className="h-7 w-7" aria-hidden />}
          title="الكورس غير متاح"
          description="قد يكون الكورس غير منشور حالياً أو تم حذفه. تصفّح الكورسات المتاحة الآن."
          action={
            <ButtonLink to="/courses" variant="gold">
              تصفّح الكورسات
            </ButtonLink>
          }
        />
      </div>
    );
  }

  const { course, sections, lectures, subscription, availableVideoIds } = data;
  const isAdmin = profile?.role === 'admin';
  const enrolled = isAdmin || isSubscriptionActive(subscription);
  const expired = subscription !== null && !isSubscriptionActive(subscription);
  const firstLectureId = lectures[0]?.id ?? '';
  const isFree = isFreeCourse(course.price);

  const handleSubscribe = () => {
    if (!profile) {
      navigate(`/login?redirect=${encodeURIComponent(`/courses/${course.id}`)}`);
      return;
    }
    navigate(`/checkout/${course.id}`);
  };

  return (
    <div className="pb-20">
      {/* رأس الكورس */}
      <section className="hero-bg py-10 text-fg sm:py-14">
        <div className="container-app grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="gold">{GRADE_SHORT_LABEL[course.grade]}</Badge>
              <Badge variant="navy" className="border-line bg-surface-2 text-fg">
                {subscriptionDurationLabel(course)}
              </Badge>
            </div>
            <h1 className="mt-4 text-2xl font-black text-fg sm:text-4xl">{course.title}</h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">{course.subtitle || course.description}</p>
            <ul className="mt-6 grid gap-2.5 sm:grid-cols-2">
              {course.features.map((feature) => (
                <li key={feature} className="flex items-start gap-2 text-sm text-muted">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-gold-600 dark:text-gold-400" aria-hidden />
                  {feature}
                </li>
              ))}
            </ul>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              {enrolled ? (
                <>
                  <ButtonLink
                    to={firstLectureId ? `/courses/${course.id}/lectures/${firstLectureId}` : '#'}
                    variant="gold"
                    size="lg"
                    icon={<PlayCircle className="h-5 w-5" aria-hidden />}
                    className={!firstLectureId ? 'pointer-events-none opacity-60' : undefined}
                  >
                    ابدأ المشاهدة
                  </ButtonLink>
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-200">
                    <ShieldCheck className="h-4 w-4" aria-hidden />
                    مشترك في هذا الكورس
                  </span>
                </>
              ) : (
                <Button variant="gold" size="lg" onClick={handleSubscribe} icon={<Sparkles className="h-5 w-5" aria-hidden />}>
                  {isFree ? 'اشترك الآن' : `اشترك الآن — ${formatCurrency(course.price)}`}
                </Button>
              )}
            </div>
            {enrolled && subscription && !isAdmin && (
              <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
                <CalendarClock className="h-4 w-4 text-gold-700 dark:text-gold-300" aria-hidden />
                اشتراكك سارٍ حتى {formatDate(subscription.endAt)}
              </p>
            )}
            {enrolled && !isAdmin && (
              <CourseCompletionBar
                completed={data.progress?.completedLectures ?? 0}
                total={lectures.length}
                className="mt-5 max-w-lg border-line bg-surface-2 text-fg [&_p]:text-fg"
                compact
              />
            )}
          </div>

          {/* على الموبايل الغلاف بوستر كبير بيزق قايمة المحاضرات لتحت — بنخفيه ونسيبه على الديسكتوب */}
          <div className="hidden lg:col-span-5 lg:block">
            <div className="overflow-hidden rounded-3xl border-2 border-gold-400/40 bg-navy-900 shadow-2xl">
              <img src={courseImageUrl(course.imageUrl)} alt={course.title} className="aspect-[16/9] w-full object-cover" fetchPriority="high" decoding="async" />
            </div>
          </div>
        </div>
      </section>

      <div className="container-app mt-10 grid gap-8 lg:grid-cols-12">
        <div className="space-y-8 lg:col-span-8">
          {/* وصف الكورس */}
          <section className="card p-5 sm:p-7">
            <h2 className="text-lg font-extrabold sm:text-xl">عن الكورس</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-loose text-muted sm:text-base">{course.description}</p>
          </section>

          {expired && (
            <Alert variant="warning" title="انتهى اشتراكك في هذا الكورس">
              أرسل طلب تجديد جديد وسيتم إعادة تفعيل جميع المحاضرات والامتحانات فور المراجعة.
              <div className="mt-3">
                <ButtonLink to={`/checkout/${course.id}`} variant="gold" size="sm">
                  تجديد الاشتراك
                </ButtonLink>
              </div>
            </Alert>
          )}

          {/* الأقسام والمحاضرات */}
          <section>
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-lg font-extrabold sm:text-xl">محتوى الكورس</h2>
              <span className="text-xs font-semibold text-muted sm:text-sm">
                {formatSections(sections.length)} • {formatLectures(lectures.length)}
              </span>
            </div>

            {sections.length === 0 ? (
              <EmptyState icon={<BookOpen className="h-7 w-7" aria-hidden />} title="لم تُضف محاضرات بعد" description="سيتم إضافة المحتوى قريباً. تابع الصفحة للاطلاع على الجديد." />
            ) : (
              <div className="space-y-4">
                {sections.map((section) => {
                  const sectionLectures = lectures.filter((lecture) => lecture.sectionId === section.id);
                  return (
                    <div key={section.id} className="card overflow-hidden">
                      <div className="border-b border-line bg-surface-2/60 px-5 py-4">
                        <h3 className="text-base font-extrabold">{section.title}</h3>
                        {section.description && <p className="mt-1 text-xs leading-relaxed text-muted">{section.description}</p>}
                      </div>
                      {sectionLectures.length === 0 ? (
                        <p className="px-5 py-6 text-sm text-muted">لا توجد محاضرات في هذا القسم بعد.</p>
                      ) : (
                        <ul className="divide-y divide-line">
                          {sectionLectures.map((lecture) => {
                            const index = lectures.findIndex((item) => item.id === lecture.id);
                            const canWatch = availableVideoIds.includes(lecture.id);
                            const exam = examByLecture.get(lecture.id);
                            return (
                              <li key={lecture.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                                <div className="flex items-start gap-3">
                                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-navy-900 text-xs font-bold text-gold-300 dark:bg-navy-800">
                                    {index + 1}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="text-sm font-bold text-fg sm:text-base">{lecture.title}</p>
                                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                                      {formatVideoDuration(lecture.durationMinutes) && (
                                        <span>{formatVideoDuration(lecture.durationMinutes)}</span>
                                      )}
                                      {lecture.attachmentsCount > 0 && (
                                        <span className="inline-flex items-center gap-1">
                                          <FileText className="h-3.5 w-3.5" aria-hidden />
                                          {lecture.attachmentsCount} مرفق
                                        </span>
                                      )}
                                      {exam && (
                                        <span className="inline-flex items-center gap-1 text-gold-700 dark:text-gold-300">
                                          <ClipboardList className="h-3.5 w-3.5" aria-hidden />
                                          امتحان
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex shrink-0 items-center gap-2">
                                  {canWatch ? (
                                    <ButtonLink
                                      to={`/courses/${course.id}/lectures/${lecture.id}`}
                                      variant={enrolled ? 'gold' : 'outline'}
                                      size="sm"
                                      icon={<PlayCircle className="h-4 w-4" aria-hidden />}
                                    >
                                      {enrolled ? 'مشاهدة' : 'معاينة مجانية'}
                                    </ButtonLink>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-lg bg-surface-2 px-3 py-2 text-xs font-semibold text-muted">
                                      <Lock className="h-3.5 w-3.5" aria-hidden />
                                      للمشتركين
                                    </span>
                                  )}
                                  {exam && enrolled && (
                                    <ButtonLink to={`/exams/${exam.id}`} variant="subtle" size="sm" icon={<Award className="h-4 w-4" aria-hidden />}>
                                      الامتحان
                                    </ButtonLink>
                                  )}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* الشريط الجانبي */}
        <aside className="space-y-5 lg:col-span-4">
          <div className="card sticky top-24 p-5 sm:p-6">
            <p className="text-xs font-semibold text-muted">{isFree ? 'الاشتراك' : 'سعر الاشتراك'}</p>
            {isFree ? (
              <p className="mt-1 text-3xl font-black text-emerald-600 dark:text-emerald-400">مجاني</p>
            ) : (
              <p className="mt-1 text-3xl font-black tabular text-fg">{formatCurrency(course.price)}</p>
            )}
            <p className="mt-1 text-xs text-muted">{subscriptionDurationLabel(course)}</p>

            <ul className="mt-5 space-y-2.5 text-sm">
              <li className="flex items-center gap-2 text-fg">
                <PlayCircle className="h-4 w-4 text-gold-600 dark:text-gold-300" aria-hidden />
                {formatLectures(lectures.length)} مسجّلة
              </li>
              <li className="flex items-center gap-2 text-fg">
                <ClipboardList className="h-4 w-4 text-gold-600 dark:text-gold-300" aria-hidden />
                {data.examsCount} امتحان إلكتروني
              </li>
              <li className="flex items-center gap-2 text-fg">
                <Award className="h-4 w-4 text-gold-600 dark:text-gold-300" aria-hidden />
                نقاط وترتيب على مستوى الكورس
              </li>
            </ul>

            <div className="mt-6">
              {enrolled ? (
                firstLectureId ? (
                  <ButtonLink to={`/courses/${course.id}/lectures/${firstLectureId}`} variant="gold" fullWidth size="lg" icon={<ArrowLeft className="h-4 w-4" aria-hidden />}>
                    متابعة المذاكرة
                  </ButtonLink>
                ) : (
                  <Button variant="subtle" fullWidth size="lg" disabled>
                    المحتوى قيد الإضافة
                  </Button>
                )
              ) : (
                <Button variant="gold" fullWidth size="lg" onClick={handleSubscribe}>
                  اشترك الآن
                </Button>
              )}
            </div>

            {!isFree && (
              <p className="mt-4 text-xs leading-relaxed text-muted">
                يتم الاشتراك بالتحويل من صفحة الدفع مع رفع صورة الإيصال، ويُفعَّل الكورس بعد المراجعة.
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

export function CourseDetailSkeleton() {
  return (
    <div className="container-app py-12">
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
