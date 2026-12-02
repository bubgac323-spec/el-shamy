import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Award, Trophy } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { getMySubscriptions, isSubscriptionActive } from '@/services/subscriptions';
import { getCourseBundle } from '@/services/courses';
import { getLeaderboard, getMyRank } from '@/services/leaderboard';
import { useAsync } from '@/hooks/useAsync';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { Avatar, Card, EmptyState, ErrorState, PageLoader, Tabs } from '@/components/ui';
import { GRADE_SHORT_LABEL } from '@/lib/constants';
import { cn, formatNumber } from '@/lib/utils';
import type { Course, LeaderboardEntry } from '@/types/models';

interface LeaderboardData {
  courses: Course[];
  entries: LeaderboardEntry[];
  total: number;
  rank: number | null;
  points: number;
}

export default function LeaderboardPage() {
  const { profile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [courseId, setCourseId] = useState(searchParams.get('course') ?? '');
  const [courses, setCourses] = useState<Course[]>([]);

  useDocumentMeta({ title: 'لوحة الشرف', description: 'ترتيب الطلاب على مستوى كل كورس.', noIndex: true });

  const uid = profile?.uid;
  useEffect(() => {
    if (!uid) return;
    let active = true;
    void (async () => {
      const subscriptions = (await getMySubscriptions(uid)).filter(isSubscriptionActive);
      const bundles = await Promise.all(subscriptions.map((subscription) => getCourseBundle(subscription.courseId)));
      if (!active) return;
      const list = bundles.filter((bundle): bundle is NonNullable<typeof bundle> => Boolean(bundle)).map((bundle) => bundle.course);
      setCourses(list);
      setCourseId((current) => (list.some((course) => course.id === current) ? current : (list[0]?.id ?? '')));
    })();
    return () => {
      active = false;
    };
  }, [uid]);

  const { data, loading, error, reload } = useAsync<LeaderboardData | null>(async () => {
    if (!uid || !courseId) return null;
    const [board, mine] = await Promise.all([getLeaderboard(courseId, 50), getMyRank(courseId, uid)]);
    return { courses, entries: board.entries, total: board.total, rank: mine.rank, points: mine.points };
  }, [courseId, uid]);

  const selectCourse = (value: string) => {
    setCourseId(value);
    setSearchParams({ course: value }, { replace: true });
  };

  if (loading && !data && courseId) return <PageLoader label="جاري تحميل الترتيب..." />;

  return (
    <div className="container-app max-w-4xl py-8 sm:py-10">
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-navy-900 text-gold-300 dark:bg-navy-800">
          <Trophy className="h-6 w-6" aria-hidden />
        </span>
        <div>
          <h1 className="text-xl font-black sm:text-2xl">لوحة الشرف</h1>
          <p className="mt-0.5 text-sm text-muted">اجمع النقاط من الامتحانات والحضور وتصدّر ترتيب كورسك.</p>
        </div>
      </div>

      {courses.length === 0 ? (
        <EmptyState className="mt-8" icon={<Award className="h-7 w-7" aria-hidden />} title="لا توجد كورسات نشطة" description="اشترك في كورس لتظهر لوحة الشرف الخاصة به." />
      ) : (
        <>
          <Tabs
            className="mt-6"
            items={courses.map((course) => ({ value: course.id, label: course.title }))}
            value={courseId}
            onChange={selectCourse}
            ariaLabel="اختر الكورس"
          />

          {error ? (
            <ErrorState className="mt-6" message={error} onRetry={reload} />
          ) : data ? (
            <>
              <Card className="mt-6 p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Avatar name={profile?.name ?? ''} size="lg" />
                    <div>
                      <p className="text-sm font-bold">ترتيبك الحالي</p>
                      <p className="text-2xl font-black tabular text-fg">{data.rank ? `#${data.rank}` : '—'}</p>
                    </div>
                  </div>
                  <div className="flex gap-6">
                    <div className="text-center">
                      <p className="text-lg font-black tabular text-fg">{formatNumber(data.points)}</p>
                      <p className="text-xs text-muted">نقاطك</p>
                    </div>
                    <div className="text-center">
                      <p className="text-lg font-black tabular text-fg">{formatNumber(data.total)}</p>
                      <p className="text-xs text-muted">إجمالي الطلاب</p>
                    </div>
                  </div>
                </div>
              </Card>

              <Card className="mt-6 overflow-hidden">
                {data.entries.length === 0 ? (
                  <p className="p-10 text-center text-sm text-muted">لا يوجد طلاب في الترتيب بعد. كن أول من يشارك في الامتحانات.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {data.entries.map((entry, index) => {
                      const isMe = entry.uid === profile?.uid;
                      return (
                        <li
                          key={entry.id}
                          className={cn('flex items-center gap-3 px-4 py-3 sm:px-5', isMe && 'bg-gold-50 dark:bg-gold-500/10')}
                        >
                          <span
                            className={cn(
                              'grid h-8 w-8 shrink-0 place-items-center rounded-xl text-xs font-black tabular',
                              index === 0
                                ? 'bg-gold-400 text-navy-950'
                                : index === 1
                                  ? 'bg-navy-200 text-navy-900 dark:bg-navy-600 dark:text-white'
                                  : index === 2
                                    ? 'bg-amber-200 text-amber-900 dark:bg-amber-500/30 dark:text-amber-100'
                                    : 'bg-surface-2 text-muted',
                            )}
                          >
                            {index + 1}
                          </span>
                          <Avatar name={entry.name} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold">
                              {entry.name}
                              {isMe && <span className="ms-2 text-xs font-semibold text-gold-700 dark:text-gold-300">(أنت)</span>}
                            </p>
                            <p className="text-[11px] text-muted">
                              {GRADE_SHORT_LABEL[entry.grade]} • {entry.examsCount} امتحان
                            </p>
                          </div>
                          <span className="shrink-0 text-sm font-black tabular text-fg">{formatNumber(entry.points)} نقطة</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
