import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, BookOpen, ClipboardCheck, ClipboardList, CreditCard, GraduationCap, TrendingUp, Trophy, Users } from 'lucide-react';
import { getDashboardStats } from '@/services/admin';
import { getPaymentRequestsPage } from '@/services/payments';
import { useAsync } from '@/hooks/useAsync';
import { useStatsRefresh } from '@/lib/events';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { Alert, Badge, ButtonLink, Card, ErrorState, LoadingBlock, StatCard } from '@/components/ui';
import { isDemoMode } from '@/lib/backend';
import { formatCurrency, formatDateTime, formatLectures, formatNumber } from '@/lib/utils';
import { PAYMENT_METHOD_LABEL } from '@/lib/constants';

export default function AdminOverviewPage() {
  useDocumentMeta({ title: 'لوحة التحكم', description: 'نظرة عامة على المنصة.', noIndex: true });

  const loadStats = useCallback(() => getDashboardStats(), []);
  const { data: stats, loading, error, reload } = useAsync(loadStats, []);
  useStatsRefresh(reload);

  const { data: pending } = useAsync(() => getPaymentRequestsPage('pending', null, 5), []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black">نظرة عامة</h1>
        <p className="mt-1 text-sm text-muted">ملخص سريع لحالة المنصة.</p>
      </div>

      {!isDemoMode && (
        <Alert variant="info" title="التصحيح التلقائي يعمل من هذه الصفحة">
          اترك لوحة التحكم مفتوحة في المتصفح ليتم تصحيح امتحانات الطلاب وإضافة نقاط الحضور فور تسليمها. المنصة تعمل بدون
          خادم (خطة Spark)، لذلك يتم التصحيح من جهازك أنت.
        </Alert>
      )}

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && !stats ? (
        <LoadingBlock rows={2} />
      ) : stats ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard icon={<Users className="h-5 w-5" aria-hidden />} label="إجمالي الطلاب" value={formatNumber(stats.students)} />
            <StatCard icon={<TrendingUp className="h-5 w-5" aria-hidden />} label="اشتراكات نشطة" value={formatNumber(stats.activeSubscriptions)} />
            <StatCard
              icon={<CreditCard className="h-5 w-5" aria-hidden />}
              label="طلبات دفع قيد المراجعة"
              value={formatNumber(stats.pendingPayments)}
              hint={stats.pendingPayments > 0 ? 'تحتاج مراجعتك' : undefined}
            />
            <StatCard
              icon={<Trophy className="h-5 w-5" aria-hidden />}
              label="متوسط درجات الامتحانات"
              value={stats.avgExamScore !== null ? `${stats.avgExamScore}%` : '—'}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard icon={<BookOpen className="h-5 w-5" aria-hidden />} label="الكورسات" value={stats.courses} hint={formatLectures(stats.lectures)} />
            <StatCard icon={<ClipboardList className="h-5 w-5" aria-hidden />} label="الامتحانات" value={stats.exams} />
            <StatCard
              icon={<ClipboardCheck className="h-5 w-5" aria-hidden />}
              label="بانتظار التصحيح"
              value={formatNumber(stats.pendingGrading)}
              hint={stats.pendingGrading > 0 ? 'تُصحَّح تلقائياً الآن' : 'لا توجد محاولات معلّقة'}
            />
            <StatCard
              icon={<GraduationCap className="h-5 w-5" aria-hidden />}
              label="مجموعات السنتر"
              value="إدارة الحضور"
              hint={stats.pendingAttendance > 0 ? `${stats.pendingAttendance} حضور بانتظار النقاط` : 'من قائمة مجموعات السنتر'}
            />
          </div>
        </>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-12">
        <Card className="p-5 xl:col-span-7">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-extrabold">أحدث طلبات الدفع</h2>
            <Link to="/admin/payments" className="text-sm font-bold text-gold-700 hover:underline dark:text-gold-300">
              عرض الكل
            </Link>
          </div>
          {!pending ? (
            <LoadingBlock rows={3} className="mt-4" />
          ) : pending.items.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">لا توجد طلبات قيد المراجعة حالياً.</p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {pending.items.map((request) => (
                <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{request.userName}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {request.courseTitle} • {PAYMENT_METHOD_LABEL[request.method]} • {formatDateTime(request.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-black tabular">{formatCurrency(request.amount)}</span>
                    <Badge variant="warning">قيد المراجعة</Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {pending && pending.items.length > 0 && (
            <ButtonLink to="/admin/payments" variant="gold" size="sm" className="mt-4" icon={<ArrowLeft className="h-4 w-4" aria-hidden />}>
              مراجعة الطلبات
            </ButtonLink>
          )}
        </Card>

        <Card className="p-5 xl:col-span-5">
          <h2 className="text-base font-extrabold">اختصارات سريعة</h2>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-1">
            {[
              { to: '/admin/courses', label: 'إضافة كورس أو محاضرة', icon: BookOpen },
              { to: '/admin/exams', label: 'إنشاء امتحان وأسئلة', icon: ClipboardList },
              { to: '/admin/students', label: 'إدارة الطلاب والأجهزة', icon: Users },
              { to: '/admin/groups', label: 'حصص السنتر وكود الحضور', icon: GraduationCap },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="flex items-center gap-3 rounded-xl border border-line px-4 py-3 text-sm font-semibold transition-colors hover:border-accent/50 hover:bg-surface-2"
                >
                  <Icon className="h-4 w-4 text-gold-600 dark:text-gold-300" aria-hidden />
                  {item.label}
                  <ArrowLeft className="ms-auto h-4 w-4 text-muted" aria-hidden />
                </Link>
              );
            })}
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted">
            تذكير: تُحفظ طلبات الدفع في صفحة «طلبات الدفع»، وتظهر علامة حمراء على القائمة عند وجود طلبات جديدة.
          </p>
        </Card>
      </div>
    </div>
  );
}
