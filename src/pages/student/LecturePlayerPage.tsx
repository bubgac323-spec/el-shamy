import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileText,
  Lock,
  PlayCircle,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { fetchCourseBundle, getCourseBundle, getLectureSecret } from '@/services/courses';
import {
  countReachedMilestones,
  getCourseLectureProgress,
  readLocalWatch,
  saveCourseProgress,
  saveLectureProgress,
  watchMilestones,
  writeLocalWatch,
} from '@/services/progress';
import { getExamByLecture, getExamProgress } from '@/services/exams';
import { getMySubscriptionsFromServer, isSubscriptionActive } from '@/services/subscriptions';
import { FIRST_SAVE_MAX_SECONDS, LECTURE_COMPLETE_PERCENT } from '@/lib/constants';
import { useAsync } from '@/hooks/useAsync';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { YouTubePlayer, type WatchProgressPayload } from '@/components/player/YouTubePlayer';
import { AttachmentList } from '@/components/common/AttachmentList';
import { Alert, Badge, ButtonLink, Card, EmptyState, ErrorState, PageLoader, ProgressBar } from '@/components/ui';
import { cn, formatDuration, formatLectures, formatNumber, formatPhone, formatVideoDuration } from '@/lib/utils';
import { updateLectureDuration } from '@/services/courses';
import { getErrorMessage, isUnavailableError } from '@/lib/errors';
import type { Course, CourseSection, Exam, ExamProgress, Lecture, LectureProgress, LectureSecret } from '@/types/models';

interface PlayerData {
  course: Course;
  sections: CourseSection[];
  lectures: Lecture[];
  lecture: Lecture;
  secret: LectureSecret | null;
  progress: Record<string, LectureProgress>;
  exam: Exam | null;
  examProgress: ExamProgress | null;
  enrolled: boolean;
  canWatch: boolean;
}

export default function LecturePlayerPage() {
  const { courseId = '', lectureId = '' } = useParams();
  const { user, profile, loading: authLoading, profileError } = useAuth();
  // نفس القاعدة: منجيبش المحاضرة قبل ما نعرف مين الطالب
  const profilePending = Boolean(user) && !profile && !profileError;
  const toast = useToast();
  const [livePercent, setLivePercent] = useState<number | null>(null);
  /** أول حفظ للمحاضرة الحالية لم ينجح بعد (قاعدته في Firestore لا تتجاوز 10 دقائق) */
  const firstSavePending = useRef(false);
  /** آخر مرة ظهر فيها تنبيه فشل الحفظ — لتفادي تكرار التنبيه كل 10 ثوانٍ */
  const lastSaveErrorAt = useRef(0);
  /** حالة الحفظ على السيرفر: آخر مرحلة اتكتبت، وحفظ أول متأخر لو حصل */
  const saveState = useRef({ reached: -1, pace: null as { base: number; at: number } | null, inFlight: false });

  useEffect(() => {
    firstSavePending.current = false;
    saveState.current = { reached: -1, pace: null, inFlight: false };
  }, [lectureId]);

  const { data, loading, error, reload } = useAsync<PlayerData | null>(async () => {
    if (!profile) throw new Error('سجّل الدخول لمشاهدة المحاضرات.');
    const isAdmin = profile.role === 'admin';
    const [bundle, subscriptions] = await Promise.all([
      // كورس غير منشور أو غير مشترك فيه → حالة فارغة ودّية بدل رسالة خطأ
      (isAdmin ? fetchCourseBundle(courseId) : getCourseBundle(courseId)).catch((err: unknown) => {
        if (isUnavailableError(err)) return null;
        throw err;
      }),
      getMySubscriptionsFromServer(profile.uid),
    ]);
    if (!bundle) return null;
    const lecture = bundle.lectures.find((item) => item.id === lectureId);
    if (!lecture) return null;

    const subscription = subscriptions.find((item) => item.courseId === courseId) ?? null;
    const enrolled = isAdmin || isSubscriptionActive(subscription);
    const canWatch = enrolled || lecture.isPreview;

    const [secret, progress, exam] = await Promise.all([
      canWatch ? getLectureSecret(lectureId) : Promise.resolve(null),
      getCourseLectureProgress(profile.uid, courseId),
      getExamByLecture(courseId, lectureId).catch(() => null),
    ]);
    const examProgress = exam ? await getExamProgress(profile.uid, exam.id) : null;

    return {
      course: bundle.course,
      sections: bundle.sections,
      lectures: bundle.lectures,
      lecture,
      secret,
      progress,
      exam,
      examProgress,
      enrolled,
      canWatch,
    };
  }, [courseId, lectureId, profile?.uid, profile?.role], !authLoading && !profilePending);

  useDocumentMeta({
    title: data ? `${data.lecture.title} — ${data.course.title}` : 'المحاضرة',
    description: data?.lecture.description || 'مشاهدة المحاضرة على منصة الشامي.',
    noIndex: true,
  });

  // عند جاهزية المشغّل نعرف مدة الفيديو الحقيقية: نحفظها مرة واحدة لو المحاضرة بلا مدة.
  // (الكتابة على lectures مقصورة على الأدمن في القواعد — فشلها هنا صامت ومقصود.)
  const handleReady = useCallback(
    (durationSeconds: number) => {
      if (!data || !Number.isFinite(durationSeconds) || durationSeconds <= 0) return;
      if (data.lecture.durationMinutes > 0) return;
      const minutes = Math.round(durationSeconds / 60);
      if (minutes < 1) return;
      void updateLectureDuration(courseId, lectureId, minutes).catch(() => undefined);
    },
    [data, courseId, lectureId],
  );

  const handleProgress = useCallback(
    (payload: WatchProgressPayload) => {
      // تقدّم المشاهدة يُحفظ للمشتركين فقط (المعاينة المجانية لا تُحتسب)
      if (!profile || !data || !data.enrolled) return;
      const saved = data.progress[lectureId];
      const local = readLocalWatch(profile.uid, lectureId);
      const watchedSeconds = Math.max(payload.watchedSeconds, saved?.watchedSeconds ?? 0, local?.watchedSeconds ?? 0);
      const percent = payload.duration > 0 ? Math.min(100, Math.round((watchedSeconds / payload.duration) * 100)) : 0;
      setLivePercent(percent);

      // 1) الموضع الدقيق على جهاز الطالب — من غير أي كتابة على السيرفر
      writeLocalWatch(profile.uid, {
        courseId,
        lectureId,
        watchedSeconds,
        lastPosition: payload.position,
        duration: payload.duration,
        updatedAt: Date.now(),
      });

      // 2) السيرفر: أول حفظ، وبعد كده عند كل مرحلة (كل 10% + نسبة فتح الامتحان)
      const milestones = watchMilestones(payload.duration, data.exam?.minWatchPercent ?? null);
      if (saveState.current.reached < 0) {
        saveState.current.reached = countReachedMilestones(milestones, saved?.watchedSeconds ?? 0);
      }
      const reached = countReachedMilestones(milestones, watchedSeconds);
      const creating = !saved && !firstSavePending.current;
      const due = creating || reached > saveState.current.reached || saveState.current.pace !== null;
      if (!due || saveState.current.inFlight) return;

      // قاعدة Firestore: أول مستند ما يتعدّاش 10 دقائق مشاهدة
      const target = creating ? Math.min(watchedSeconds, FIRST_SAVE_MAX_SECONDS) : watchedSeconds;
      if (creating && watchedSeconds > FIRST_SAVE_MAX_SECONDS) {
        saveState.current.pace = { base: target, at: Date.now() };
      }
      // لو أول حفظ اتأخر (الشبكة قطعت)، منكتبش زيادة أكبر من الزمن اللي عدّى فعلاً
      const pace = saveState.current.pace;
      const written = pace ? Math.min(watchedSeconds, Math.round(pace.base + (Date.now() - pace.at) / 1000)) : target;
      const writtenPercent = payload.duration > 0 ? Math.min(100, Math.round((written / payload.duration) * 100)) : 0;
      const completedOnServer = writtenPercent >= LECTURE_COMPLETE_PERCENT;
      const othersCompleted = Object.values(data.progress).filter((item) => item.lectureId !== lectureId && item.completed).length;
      const input = {
        uid: profile.uid,
        courseId,
        lectureId,
        watchedSeconds: written,
        lastPosition: payload.position,
        duration: payload.duration,
        completedLectures: othersCompleted + (completedOnServer ? 1 : 0),
        totalLectures: data.lectures.length,
      };

      saveState.current.inFlight = true;
      void saveLectureProgress(input)
        .then(() => {
          firstSavePending.current = true;
          saveState.current.reached = Math.max(saveState.current.reached, countReachedMilestones(milestones, written));
          if (saveState.current.pace && written >= watchedSeconds) saveState.current.pace = null;
          // شريط إتمام الكورس يُكتب مرة واحدة لما المحاضرة تكتمل
          if (completedOnServer && !saved?.completed) {
            void saveCourseProgress(input).catch(() => undefined);
          }
        })
        .catch((err: unknown) => {
          if (Date.now() - lastSaveErrorAt.current < 60_000) return;
          lastSaveErrorAt.current = Date.now();
          toast.error(getErrorMessage(err, 'تعذّر حفظ موضع المشاهدة. تحقق من اتصالك بالإنترنت.'));
        })
        .finally(() => {
          saveState.current.inFlight = false;
        });
    },
    [profile, data, courseId, lectureId, toast],
  );

  const currentIndex = useMemo(() => data?.lectures.findIndex((item) => item.id === lectureId) ?? -1, [data, lectureId]);

  // نفس الحكاية: ما نعلنش «للمشتركين» قبل ما نعرف حالة الاشتراك
  // الحساب مسجّل بس ملفه لسه بيوصل؟ نستنى. ممنوع نعرض «اشترك الآن» أو «للمشتركين» قبل ما نعرف الاشتراك
  // نفس القاعدة: مفيش «للمشتركين» قبل ما يخلص التحميل
  if (authLoading || profilePending || loading) return <PageLoader label="جاري تحميل المحاضرة..." />;
  if (error) {
    return (
      <div className="container-app py-12">
        <ErrorState message={error} onRetry={reload} />
        <div className="mt-4 text-center">
          <ButtonLink to={`/courses/${courseId}`} variant="outline">
            العودة للكورس
          </ButtonLink>
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="container-app py-12">
        <EmptyState
          icon={<PlayCircle className="h-7 w-7" aria-hidden />}
          title="المحاضرة غير متاحة"
          description="قد تكون المحاضرة غير موجودة أو أن الكورس غير منشور أو أنك غير مشترك فيه."
          action={
            <ButtonLink to={`/courses/${courseId}`} variant="gold">
              العودة للكورس
            </ButtonLink>
          }
        />
      </div>
    );
  }

  const { course, sections, lectures, lecture, secret, progress, exam, examProgress, enrolled, canWatch } = data;
  const lectureProgress = progress[lectureId];
  const localWatch = profile ? readLocalWatch(profile.uid, lectureId) : null;
  const savedPercent = lectureProgress?.percent ?? 0;
  const localPercent =
    localWatch && localWatch.duration > 0
      ? Math.min(100, Math.round((localWatch.watchedSeconds / localWatch.duration) * 100))
      : 0;
  // العرض: الأحدث بين السيرفر والجهاز والجلسة الحالية
  const watchedPercent = Math.max(savedPercent, localPercent, livePercent ?? 0);
  // فتح الامتحان يتحقق من السيرفر فقط (القواعد هي الحكم) + الجلسة الحالية
  const serverPercent = Math.max(savedPercent, livePercent ?? 0);
  const resumePosition = Math.max(lectureProgress?.lastPosition ?? 0, localWatch?.lastPosition ?? 0);
  const resumeWatchedSeconds = Math.max(lectureProgress?.watchedSeconds ?? 0, localWatch?.watchedSeconds ?? 0);
  const prevLecture = currentIndex > 0 ? lectures[currentIndex - 1] : null;
  const nextLecture = currentIndex >= 0 && currentIndex < lectures.length - 1 ? lectures[currentIndex + 1] : null;
  const examUnlocked = exam ? serverPercent >= exam.minWatchPercent : false;
  const attemptsLeft = exam ? Math.max(0, exam.attemptsAllowed - (examProgress?.attemptsUsed ?? 0)) : 0;

  return (
    <div className="pb-16">
      <div className="sticky top-16 z-30 border-b border-line bg-surface/95 backdrop-blur sm:top-20">
        <div className="container-app flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <Link to={`/courses/${course.id}`} className="inline-flex items-center gap-1 font-semibold text-muted transition-colors hover:text-fg">
              <ArrowRight className="h-4 w-4" aria-hidden />
              {course.title}
            </Link>
            <span className="text-line" aria-hidden>
              /
            </span>
            <span className="truncate font-bold text-fg">{lecture.title}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* من جوه الدرس: دوسة واحدة ترجّعك لكورساتك أو توديك لكورس تاني */}
            <Link
              to="/courses?tab=mine"
              className="rounded-xl bg-surface-2 px-3 py-1.5 text-xs font-bold text-fg transition-colors hover:bg-line"
            >
              كورساتي
            </Link>
            <Link
              to="/courses?tab=all"
              className="rounded-xl px-3 py-1.5 text-xs font-bold text-muted transition-colors hover:bg-surface-2 hover:text-fg"
            >
              كل الكورسات
            </Link>
            {/* الامتحان كان مدفون تحت الفيديو — بقى دوسة واحدة من فوق */}
            {exam &&
              (examUnlocked ? (
                <Link
                  to={`/exams/${exam.id}`}
                  className="inline-flex items-center gap-1 rounded-xl bg-gold-500/15 px-3 py-1.5 text-xs font-bold text-gold-800 transition-colors hover:bg-gold-500/25 dark:text-gold-200"
                >
                  <Award className="h-3.5 w-3.5" aria-hidden />
                  الامتحان
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold text-muted">
                  <Lock className="h-3.5 w-3.5" aria-hidden />
                  الامتحان يفتح بعد {formatNumber(exam.minWatchPercent)}%
                </span>
              ))}
            {enrolled ? (
              <Badge variant="success">مشترك</Badge>
            ) : lecture.isPreview ? (
              <Badge variant="warning">معاينة مجانية</Badge>
            ) : (
              <Badge variant="navy">محتاج تشترك</Badge>
            )}
          </div>
        </div>
      </div>

      <div className="container-app mt-6 grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {canWatch && secret?.videoId ? (
            <YouTubePlayer
              key={lectureId}
              videoId={secret.videoId}
              title={lecture.title}
              watermarkText={`${profile?.name ?? ''} — ${formatPhone(profile?.phone ?? '')}`}
              initialPosition={resumePosition}
              initialWatchedSeconds={resumeWatchedSeconds}
              onProgress={handleProgress}
              onReady={handleReady}
            />
          ) : canWatch ? (
            <Alert variant="error" title="تعذّر تحميل الفيديو">
              لم نتمكن من الوصول إلى فيديو هذه المحاضرة. تأكد من أن اشتراكك سارٍ ثم أعد المحاولة.
              <div className="mt-3">
                <ButtonLink to={`/courses/${course.id}`} variant="outline" size="sm">
                  العودة للكورس
                </ButtonLink>
              </div>
            </Alert>
          ) : (
            <Card className="p-8 text-center">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-surface-2 text-muted">
                <Lock className="h-7 w-7" aria-hidden />
              </span>
              <h1 className="mt-4 text-xl font-extrabold">هذه المحاضرة للمشتركين فقط</h1>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
                اشترك في الكورس لمشاهدة جميع المحاضرات وحل الامتحانات ومتابعة تقدّمك.
              </p>
              <ButtonLink to={`/checkout/${course.id}`} variant="gold" size="lg" className="mt-6" icon={<Sparkles className="h-5 w-5" aria-hidden />}>
                اشترك الآن
              </ButtonLink>
            </Card>
          )}

          {/* عنوان المحاضرة والوصف */}
          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-xl font-extrabold sm:text-2xl">{lecture.title}</h1>
                <p className="mt-1 text-xs text-muted">
                  المحاضرة {formatNumber(currentIndex + 1)} من {formatNumber(lectures.length)}
                  {formatVideoDuration(lecture.durationMinutes) ? ` • ${formatVideoDuration(lecture.durationMinutes)}` : ''}
                </p>
              </div>
              <div className="w-full sm:w-52">
                <ProgressBar value={watchedPercent} showLabel label="شفت كام من المحاضرة" />
              </div>
            </div>
            {lecture.description && (
              <p className="mt-4 whitespace-pre-line border-t border-line pt-4 text-sm leading-loose text-muted">{lecture.description}</p>
            )}
          </Card>

          {/* الامتحان */}
          {exam && (
            <Card className="p-5 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gold-100 text-gold-700 dark:bg-gold-500/15 dark:text-gold-300">
                    <ClipboardList className="h-5 w-5" aria-hidden />
                  </span>
                  <div>
                    <h2 className="text-base font-extrabold">{exam.title}</h2>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      {formatNumber(exam.questionCount)} سؤال • {formatNumber(exam.durationMinutes)} دقيقة • {formatNumber(exam.totalMarks)} درجة
                      {examProgress && examProgress.attemptsUsed > 0 && ` • أفضل نتيجة ${formatNumber(Math.round(examProgress.bestScore))}%`}
                    </p>
                  </div>
                </div>

                {enrolled ? (
                  examUnlocked ? (
                    <ButtonLink to={`/exams/${exam.id}`} variant="gold" icon={<Award className="h-4 w-4" aria-hidden />}>
                      {attemptsLeft > 0 ? 'ابدأ الامتحان' : 'عرض النتيجة'}
                    </ButtonLink>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-surface-2 px-4 py-2.5 text-xs font-bold text-muted">
                      <Lock className="h-4 w-4" aria-hidden />
                      الامتحان يفتح لما تشوف {formatNumber(exam.minWatchPercent)}% من المحاضرة
                    </span>
                  )
                ) : (
                  <Badge variant="neutral">للمشتركين</Badge>
                )}
              </div>

              {enrolled && !examUnlocked && (
                <p className="mt-4 border-t border-line pt-4 text-xs font-semibold text-muted">
                  شفت {formatNumber(Math.round(watchedPercent))}% من المحاضرة — فاضل {formatNumber(Math.max(0, Math.round(exam.minWatchPercent - watchedPercent)))}% والامتحان يفتح.
                </p>
              )}
            </Card>
          )}

          {/* المرفقات */}
          {canWatch && (
            <Card className="p-5 sm:p-6">
              <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold">
                <FileText className="h-5 w-5 text-gold-600 dark:text-gold-300" aria-hidden />
                مرفقات المحاضرة
              </h2>
              <AttachmentList attachments={secret?.attachments ?? []} />
            </Card>
          )}

          {/* التنقل بين المحاضرات */}
          <div className="flex items-center justify-between gap-3">
            {prevLecture ? (
              <ButtonLink
                to={`/courses/${course.id}/lectures/${prevLecture.id}`}
                variant="outline"
                icon={<ChevronRight className="h-4 w-4" aria-hidden />}
              >
                السابقة
              </ButtonLink>
            ) : (
              <span />
            )}
            {nextLecture ? (
              <ButtonLink to={`/courses/${course.id}/lectures/${nextLecture.id}`} variant="primary">
                التالية
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </ButtonLink>
            ) : (
              <ButtonLink to={`/courses/${course.id}`} variant="subtle">
                العودة للكورس
              </ButtonLink>
            )}
          </div>
        </div>

        {/* قائمة المحاضرات */}
        <aside className="lg:col-span-4">
          <Card className="overflow-hidden lg:sticky lg:top-24">
            <div className="border-b border-line bg-surface-2/60 px-4 py-3">
              <h2 className="text-sm font-extrabold">قائمة المحاضرات</h2>
              <p className="mt-0.5 text-xs text-muted">
                {formatLectures(lectures.length)} • {Object.values(progress).filter((item) => item.completed).length} مكتملة
              </p>
            </div>
            <div className="max-h-[60vh] overflow-y-auto">
              {sections.map((section) => {
                const sectionLectures = lectures.filter((item) => item.sectionId === section.id);
                if (sectionLectures.length === 0) return null;
                return (
                  <div key={section.id}>
                    <p className="border-b border-line bg-surface px-4 py-2 text-xs font-bold text-muted">{section.title}</p>
                    <ul className="divide-y divide-line">
                      {sectionLectures.map((item) => {
                        const index = lectures.findIndex((lectureItem) => lectureItem.id === item.id);
                        const active = item.id === lectureId;
                        const itemProgress = progress[item.id];
                        const locked = !enrolled && !item.isPreview;
                        return (
                          <li key={item.id}>
                            <Link
                              to={`/courses/${course.id}/lectures/${item.id}`}
                              className={cn(
                                'flex items-center gap-3 px-4 py-3 transition-colors',
                                active ? 'bg-gold-50 dark:bg-gold-500/10' : 'hover:bg-surface-2',
                              )}
                              aria-current={active ? 'page' : undefined}
                            >
                              <span
                                className={cn(
                                  'grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-bold',
                                  active
                                    ? 'bg-accent text-accent-fg'
                                    : itemProgress?.completed
                                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                      : 'bg-surface-2 text-muted',
                                )}
                              >
                                {itemProgress?.completed ? (
                                  <CheckCircle2 className="h-4 w-4" aria-hidden />
                                ) : locked ? (
                                  <Lock className="h-3.5 w-3.5" aria-hidden />
                                ) : (
                                  index + 1
                                )}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className={cn('block truncate text-sm', active ? 'font-extrabold text-fg' : 'font-semibold text-fg/90')}>
                                  {item.title}
                                </span>
                                <span className="mt-0.5 flex items-center gap-2 text-[11px] text-muted">
                                  {formatVideoDuration(item.durationMinutes) && (
                                    <span>{formatVideoDuration(item.durationMinutes)}</span>
                                  )}
                                  {itemProgress && !itemProgress.completed && itemProgress.lastPosition > 0 && (
                                    <span className="inline-flex items-center gap-1 text-gold-700 dark:text-gold-300">
                                      <PlayCircle className="h-3 w-3" aria-hidden />
                                      {formatDuration(itemProgress.lastPosition)}
                                    </span>
                                  )}
                                  {item.hasExam && <span>• امتحان</span>}
                                </span>
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
            {!enrolled && lecture.isPreview && (
              <div className="border-t border-line p-4">
                <Alert variant="warning" className="p-3">
                  <span className="flex items-start gap-2 text-xs">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    أنت تشاهد معاينة مجانية. اشترك لفتح جميع المحاضرات.
                  </span>
                </Alert>
                <ButtonLink to={`/checkout/${course.id}`} variant="gold" size="sm" fullWidth className="mt-3">
                  اشترك في الكورس
                </ButtonLink>
              </div>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}
