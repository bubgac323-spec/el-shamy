import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  PlayCircle,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { isSubscriptionActive, subscribeMySubscriptions } from '@/services/subscriptions';
import { getLastWatchPosition, getMyCourseProgress } from '@/services/progress';
import { getCourseBundle } from '@/services/courses';
import { getMyRank } from '@/services/leaderboard';
import { subscribeMyPaymentRequests } from '@/services/payments';
import { getPendingAttempts } from '@/services/exams';
import { isProfileComplete } from '@/services/users';
import { isUnavailableError } from '@/lib/errors';
import { useAsync } from '@/hooks/useAsync';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { Alert, Avatar, Badge, ButtonLink, Card, EmptyState, ErrorState, PageLoader, StatCard } from '@/components/ui';
import { RedeemCodeCard } from '@/components/student/RedeemCodeCard';
import { CourseCompletionBar } from '@/components/student/CourseCompletionBar';
import { GRADE_LABEL, PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from '@/lib/constants';
import { courseImageUrl, daysRemaining, formatCount, formatDate, formatDuration, formatNumber, formatRelativeTime, AR } from '@/lib/utils';
import type { CourseBundle, CourseProgress, ExamAttempt, PaymentRequest, Subscription } from '@/types/models';
import type { LastWatchPosition } from '@/services/progress';

interface CourseCardData {
  subscription: Subscription;
  bundle: CourseBundle;
  progress: CourseProgress | null;
  rank: number | null;
  total: number;
}

interface DashboardData {
  cards: CourseCardData[];
  /**
   * اشتراكات كورساتها اتحذفت. القواعد تمنع قراءة الكورس المحذوف، فبدل ما يفشل
   * التحميل كله بنعرضها كارت صغير «هذا الكورس لم يعد متاحاً» بدون رابط.
   */
  missingCourses: Subscription[];
  watch: LastWatchPosition | null;
  watchBundle: CourseBundle | null;
  completedLectures: number;
  points: number;
  bestRank: number | null;
  pendingAttempts: ExamAttempt[];
}

export default function DashboardPage() {
  const { profile } = useAuth();
  const [requests, setRequests] = useState<PaymentRequest[]>([]);
  // اشتراكات المستخدم: مستمع واحد يغذّي أول رسم وأي تحديث لاحق
  const subsRef = useRef<Subscription[] | null>(null);
  const [subsVersion, setSubsVersion] = useState(0);

  useDocumentMeta({ title: 'لوحة الطالب', description: 'متابعة كورساتك وتقدّمك على منصة الشامي.', noIndex: true });

  const { data, loading, error, reload } = useAsync<DashboardData | null>(async () => {
    if (!profile) throw new Error('سجّل الدخول أولاً.');
    // الاشتراكات تأتي من مستمع واحد فقط (subscribeMySubscriptions أدناه) — بلا قراءة ثانية
    const subscriptions = subsRef.current;
    if (subscriptions === null) return null;
    const [progressList, watch, pendingAttempts] = await Promise.all([
      getMyCourseProgress(profile.uid),
      getLastWatchPosition(profile.uid),
      getPendingAttempts(profile.uid),
    ]);
    const active = subscriptions.filter(isSubscriptionActive);
    // كل كورس على حدة: كورس محذوف (permission-denied / not-found) ما يوقفش باقي اللوحة
    const loaded = await Promise.all(
      active.map(async (subscription) => {
        try {
          const [bundle, rank] = await Promise.all([
            getCourseBundle(subscription.courseId),
            getMyRank(subscription.courseId, profile.uid).catch(() => ({ rank: null, points: 0, total: 0 })),
          ]);
          return { subscription, bundle, rank };
        } catch (err) {
          if (isUnavailableError(err)) return { subscription, bundle: null, rank: { rank: null, points: 0, total: 0 } };
          throw err;
        }
      }),
    );

    const cards: CourseCardData[] = loaded
      .filter((item): item is typeof item & { bundle: CourseBundle } => Boolean(item.bundle))
      .map(({ subscription, bundle, rank }) => ({
        subscription,
        bundle,
        progress: progressList.find((item) => item.courseId === subscription.courseId) ?? null,
        rank: rank.rank,
        total: rank.total,
      }));
    const missingCourses = loaded.filter((item) => !item.bundle).map((item) => item.subscription);

    // آخر محاضرة اتوقفت عندها قد تكون في كورس اتحذف — تُتجاهل بهدوء
    const watchBundle = watch
      ? await getCourseBundle(watch.courseId).catch(() => null)
      : null;
    const ranksValues = loaded
      .map((item) => item.rank.rank)
      .filter((value): value is number => value !== null);

    return {
      cards,
      missingCourses,
      watch,
      watchBundle,
      completedLectures: progressList.reduce((sum, item) => sum + item.completedLectures, 0),
      points: profile.points,
      bestRank: ranksValues.length > 0 ? Math.min(...ranksValues) : null,
      pendingAttempts,
    };
  }, [profile?.uid, profile?.points, subsVersion]);

  const uid = profile?.uid;

  // اشتراكاتي لحظياً: نعيد التحميل فقط لما تتغيّر مجموعة الاشتراكات النشطة
  // (إضافة كورس، تمديد، انتهاء) — لا لكل لقطة، حتى لا ندخل في حلقة تحديث.
  const activeSignatureRef = useRef<string | null>(null);
  useEffect(() => {
    if (!uid) return;
    return subscribeMySubscriptions(
      uid,
      (items) => {
        subsRef.current = items;
        const signature = items
          .filter(isSubscriptionActive)
          .map((item) => `${item.courseId}:${item.endAt.toMillis()}`)
          .sort()
          .join('|');
        // أول لقطة تفكّ التحميل، وبعدها نعيد التحميل فقط عند تغيّر حقيقي
        if (activeSignatureRef.current === signature) return;
        activeSignatureRef.current = signature;
        setSubsVersion((value) => value + 1);
      },
      () => {
        // فشل المستمع لا يعلّق الصفحة: نكمل بلا اشتراكات
        if (subsRef.current === null) {
          subsRef.current = [];
          setSubsVersion((value) => value + 1);
        }
      },
    );
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    return subscribeMyPaymentRequests(
      uid,
      (items) => setRequests(items),
      () => setRequests([]),
    );
  }, [uid]);

  const continueLecture = useMemo(() => {
    if (!data?.watch || !data.watchBundle) return null;
    const lecture = data.watchBundle.lectures.find((item) => item.id === data.watch?.lectureId);
    if (!lecture) return null;
    return { lecture, course: data.watchBundle.course, position: data.watch.position };
  }, [data]);

  // انتظار أول لقطة اشتراكات ليس خطأ — نعرض التحميل لا شاشة الخطأ
  if ((loading || !data) && !error) return <PageLoader label="جاري تحميل لوحتك..." />;
  if (error || !data || !profile) {
    return (
      <div className="container-app py-12">
        <ErrorState
          title="تعذّر تحميل لوحتك"
          message={error ?? 'تعذّر تحميل بياناتك. حدّث الصفحة وحاول مرة أخرى.'}
          onRetry={reload}
        />
      </div>
    );
  }

  const pendingRequests = requests.filter((item) => item.status === 'pending');

  return (
    <div className="container-app space-y-8 py-8 sm:py-10">
      {/* الترحيب */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Avatar name={profile.name} size="xl" />
          <div>
            <h1 className="text-xl font-black sm:text-2xl">أهلاً يا {profile.name.split(' ')[0]} 👋</h1>
            <p className="mt-1 text-sm text-muted">
              {profile.grade ? GRADE_LABEL[profile.grade] ?? 'الصف غير محدد' : 'الصف غير محدد'} • {profile.governorate || 'المحافظة غير محددة'}
            </p>
          </div>
        </div>
        <ButtonLink to="/courses" variant="outline" icon={<BookOpen className="h-4 w-4" aria-hidden />}>
          تصفّح الكورسات
        </ButtonLink>
      </div>

      {/* حساب أُنشئ مباشرة في Firebase Authentication: يكمل بياناته قبل الاشتراك */}
      {!isProfileComplete(profile) && (
        <Alert variant="warning" title="أكمل بيانات حسابك">
          رقم الموبايل والصف الدراسي والمحافظة مطلوبة قبل الاشتراك في أي كورس.
          <div className="mt-3">
            <ButtonLink to="/dashboard/profile" variant="outline" size="sm">
              إكمال البيانات الآن
            </ButtonLink>
          </div>
        </Alert>
      )}

      {/* أول حاجة الطالب يشوفها: كورسه وزر واحد كبير يدخّله */}
      {data.cards.length > 0 && (() => {
        const hero = data.cards[0];
        const examLecture = hero.bundle.lectures.find((item) => item.hasExam) ?? null;
        const nextLecture =
          hero.bundle.lectures.find((item) => item.id === hero.progress?.lastLectureId) ?? hero.bundle.lectures[0];
        const target = nextLecture
          ? `/courses/${hero.bundle.course.id}/lectures/${nextLecture.id}`
          : `/courses/${hero.bundle.course.id}`;
        return (
          <Card className="p-4 sm:p-5">
            <div className="flex items-start gap-4">
              <img
                src={courseImageUrl(hero.bundle.course.imageUrl)}
                alt={hero.bundle.course.title}
                className="h-20 w-28 shrink-0 rounded-xl object-cover"
                loading="eager"
                decoding="async"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-gold-700 dark:text-gold-300">كورسك الحالي</p>
                <h2 className="mt-1 text-base font-extrabold leading-snug sm:text-lg">{hero.bundle.course.title}</h2>
                <CourseCompletionBar
                  completed={hero.progress?.completedLectures ?? 0}
                  total={hero.bundle.lectures.length}
                  className="mt-3"
                  compact
                />
              </div>
            </div>
            <ButtonLink
              to={target}
              variant="gold"
              size="lg"
              fullWidth
              className="mt-4"
              icon={<PlayCircle className="h-5 w-5" aria-hidden />}
            >
              ادخل الكورس
            </ButtonLink>
            {/* الامتحان كان مدفون: من الداشبورد للامتحان في دوسة (يفتح على المحاضرة اللي فيها الامتحان) */}
            {examLecture && (
              <ButtonLink
                to={`/courses/${hero.bundle.course.id}/lectures/${examLecture.id}`}
                variant="outline"
                fullWidth
                className="mt-2"
                icon={<Award className="h-5 w-5" aria-hidden />}
              >
                الامتحان
              </ButtonLink>
            )}
            {data.cards.length > 1 ? (
              <Link
                to="/courses?tab=mine"
                className="mt-3 block text-center text-sm font-bold text-gold-700 hover:underline dark:text-gold-300"
              >
                عرض كل كورساتي ({formatNumber(data.cards.length)})
              </Link>
            ) : (
              <Link
                to="/courses"
                className="mt-3 block text-center text-sm font-bold text-gold-700 hover:underline dark:text-gold-300"
              >
                + كورس جديد
              </Link>
            )}
          </Card>
        );
      })()}

      {/* كود التفعيل — أول حاجة تحت الترحيب: ده اللي الطالب الجديد بيدوّر عليه */}
      <RedeemCodeCard onRedeemed={reload} />

      {/* الإحصائيات */}
      <div className="grid grid-cols-2 gap-3">
        <StatCard
          className="p-3"
          icon={<Sparkles className="h-5 w-5" aria-hidden />}
          label="نقاطك"
          value={formatCount(data.points, { one: 'نقطة واحدة', two: 'نقطتان', few: 'نقاط', many: 'نقطة' })}
          hint={data.points > 0 ? 'من الامتحانات والحضور' : 'لسه مفيش نقاط — بتكسبها من الامتحانات والحضور'}
        />
        <StatCard className="p-3" icon={<BookOpen className="h-5 w-5" aria-hidden />} label="الكورسات المشترك بها" value={formatCount(data.cards.length, { one: 'كورس واحد', two: 'كورسان', few: 'كورسات', many: 'كورس' })} />
        <StatCard className="p-3" icon={<CheckCircle2 className="h-5 w-5" aria-hidden />} label="محاضرات مكتملة" value={formatCount(data.completedLectures, AR.lecture)} />
        <StatCard
          className="p-3"
          icon={<Trophy className="h-5 w-5" aria-hidden />}
          label="أفضل ترتيب"
          value={data.bestRank ? `#${formatNumber(data.bestRank)}` : 'لسه'}
          hint={data.bestRank ? 'على مستوى الكورس' : 'بيتحسب أول ما تخلّص امتحان'}
        />
      </div>

      {/* كود التفعيل — المكان الوحيد لتفعيل الكود عند الطالب */}

      {/* امتحانات بانتظار التصحيح */}
      {data.pendingAttempts.length > 0 && (
        <Alert variant="info" title="امتحان قيد التصحيح">
          {data.pendingAttempts.length === 1
            ? 'تم تسليم امتحان واحد ويجري تصحيحه تلقائياً.'
            : `تم تسليم ${data.pendingAttempts.length} امتحانات ويجري تصحيحها تلقائياً.`}{' '}
          ستظهر النتيجة فور جاهزيتها.
          <div className="mt-3">
            <ButtonLink
              to={`/exams/${data.pendingAttempts[0].examId}/result/${data.pendingAttempts[0].id}`}
              variant="outline"
              size="sm"
            >
              متابعة النتيجة
            </ButtonLink>
          </div>
        </Alert>
      )}

      {/* كمّل المشاهدة — بس لو مش نفس الكورس اللي فوق */}
      {continueLecture && continueLecture.course.id !== data.cards[0]?.bundle.course.id && (
        <Card className="overflow-hidden">
          <div className="grid items-center gap-6 p-5 sm:grid-cols-12 sm:p-6">
            <div className="sm:col-span-4">
              <img src={courseImageUrl(continueLecture.course.imageUrl)} alt={continueLecture.course.title} className="aspect-[16/9] w-full rounded-2xl object-cover" loading="lazy" decoding="async" />
            </div>
            <div className="sm:col-span-8">
              <Badge variant="gold">كمّل المشاهدة</Badge>
              <h2 className="mt-3 text-lg font-extrabold sm:text-xl">{continueLecture.lecture.title}</h2>
              <p className="mt-1 text-sm text-muted">{continueLecture.course.title}</p>
              <p className="mt-2 text-xs text-muted">
                توقفت عند <span className="font-bold tabular text-fg" dir="ltr">{formatDuration(continueLecture.position)}</span>
              </p>
              <ButtonLink
                to={`/courses/${continueLecture.course.id}/lectures/${continueLecture.lecture.id}`}
                variant="gold"
                className="mt-4"
                icon={<PlayCircle className="h-5 w-5" aria-hidden />}
              >
                كمّل المشاهدة
              </ButtonLink>
            </div>
          </div>
        </Card>
      )}

      {/* الكورسات — بتختفي لو كارت الكورس فوق بيغطيها */}
      {data.cards.length !== 1 && (
      <section>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold sm:text-xl">كورساتي</h2>
          <Link to="/courses" className="text-sm font-bold text-gold-700 hover:underline dark:text-gold-300">
            + كورس جديد
          </Link>
        </div>

        {data.missingCourses.length > 0 && (
          <ul className="mb-4 space-y-2">
            {data.missingCourses.map((subscription) => (
              <li
                key={subscription.id}
                className="flex items-center gap-3 rounded-2xl border border-dashed border-line bg-surface-2/50 px-4 py-3"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface text-muted">
                  <BookOpen className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-fg">{subscription.courseTitle}</p>
                  <p className="text-xs text-muted">هذا الكورس لم يعد متاحاً</p>
                </div>
              </li>
            ))}
          </ul>
        )}

        {data.cards.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-7 w-7" aria-hidden />}
            title="لا توجد كورسات نشطة"
            description="اشترك في كورس لتبدأ المذاكرة وتظهر محاضراتك وتقدّمك هنا. عندك كود تفعيل؟ اكتبه فوق وافتح كورسك."
            action={
              <ButtonLink to="/courses" variant="gold">
                تصفّح الكورسات
              </ButtonLink>
            }
          />
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            {data.cards.map((card) => {
              const lastLecture = card.bundle.lectures.find((item) => item.id === card.progress?.lastLectureId) ?? card.bundle.lectures[0];
              const remaining = daysRemaining(card.subscription.endAt);
              return (
                <Card key={card.subscription.id} className="flex flex-col p-5">
                  <div className="flex items-start gap-4">
                    <img src={courseImageUrl(card.bundle.course.imageUrl)} alt={card.bundle.course.title} className="h-20 w-28 shrink-0 rounded-xl object-cover" loading="lazy" decoding="async" />
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-base font-extrabold">{card.bundle.course.title}</h3>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                        <CalendarClock className="h-3.5 w-3.5" aria-hidden />
                        ينتهي {formatDate(card.subscription.endAt)} ({remaining} يوم)
                      </p>
                      {card.rank && (
                        <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-gold-700 dark:text-gold-300">
                          <Trophy className="h-3.5 w-3.5" aria-hidden />
                          ترتيبك #{card.rank} من {card.total}
                        </p>
                      )}
                    </div>
                  </div>

                  <CourseCompletionBar
                    completed={card.progress?.completedLectures ?? 0}
                    total={card.bundle.lectures.length}
                    className="mt-4"
                    compact
                  />

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                    <span className="truncate text-xs text-muted">{lastLecture ? `آخر محاضرة: ${lastLecture.title}` : 'لم تبدأ بعد'}</span>
                    <div className="flex items-center gap-2">
                      <ButtonLink to={`/dashboard/leaderboard?course=${card.bundle.course.id}`} variant="subtle" size="sm" icon={<Award className="h-4 w-4" aria-hidden />}>
                        الترتيب
                      </ButtonLink>
                      {lastLecture && (
                        <ButtonLink to={`/courses/${card.bundle.course.id}/lectures/${lastLecture.id}`} variant="gold" size="sm" icon={<PlayCircle className="h-4 w-4" aria-hidden />}>
                          {card.progress?.lastLectureId ? 'كمّل' : 'ابدأ'}
                        </ButtonLink>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>
      )}

      {/* طلبات الدفع + الحضور */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold">طلبات الدفع</h2>
            <Link to="/dashboard/payments" className="text-sm font-bold text-gold-700 hover:underline dark:text-gold-300">
              عرض الكل
            </Link>
          </div>
          <Card className="p-5">
            {requests.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">لم ترسل أي طلبات دفع بعد.</p>
            ) : (
              <ul className="space-y-3">
                {requests.slice(0, 4).map((request) => (
                  <li key={request.id} className="flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold">{request.courseTitle}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {PAYMENT_METHOD_LABEL[request.method]} • {formatRelativeTime(request.createdAt)}
                      </p>
                    </div>
                    <Badge variant={request.status === 'approved' ? 'success' : request.status === 'rejected' ? 'danger' : 'warning'}>
                      {PAYMENT_STATUS_LABEL[request.status]}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
            {pendingRequests.length > 0 && (
              <Alert variant="info" className="mt-4 p-3">
                <span className="flex items-center gap-2 text-xs">
                  <CreditCard className="h-4 w-4 shrink-0" aria-hidden />
                  لديك {pendingRequests.length} طلب قيد المراجعة.
                </span>
              </Alert>
            )}
          </Card>
        </section>

      </div>
    </div>
  );
}
