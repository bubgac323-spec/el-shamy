import { useCallback, useMemo, useState } from 'react';
import { Ban, CheckCircle2, Eye, MessageCircle, PlusCircle, RefreshCw, Search, Smartphone, Users } from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import {
  getStudentAttempts,
  getStudentPayments,
  getStudentSubscriptions,
  getStudentsPage,
  resetUserDevice,
  searchStudents,
  setStudentPhoneVerification,
  setUserBlocked,
} from '@/services/admin';
import { getAllCourses } from '@/services/courses';
import { activateSubscription } from '@/services/subscriptions';
import { ADMIN_PAGE_SIZE, GRADE_SHORT_LABEL, PAYMENT_STATUS_LABEL } from '@/lib/constants';
import { useAsync, useCursorPagination, useDebouncedValue } from '@/hooks/useAsync';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { emitStatsRefresh } from '@/lib/events';
import { Alert, Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Field, Input, LoadingBlock, Modal, Pagination, Select } from '@/components/ui';
import { formatCurrency, formatDate, formatDateTime, formatNumber, formatPhone } from '@/lib/utils';
import { getErrorMessage } from '@/lib/errors';

import { useAuth } from '@/contexts/AuthContext';
import type { AppUser, Course, ExamAttempt, PaymentRequest, Subscription } from '@/types/models';

export default function AdminStudentsPage() {
  const toast = useToast();
  const { profile: adminProfile } = useAuth();
  const [search, setSearch] = useState('');
  const term = useDebouncedValue(search.trim(), 350);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [detailsFor, setDetailsFor] = useState<AppUser | null>(null);
  const [enrollFor, setEnrollFor] = useState<AppUser | null>(null);
  const [resetFor, setResetFor] = useState<AppUser | null>(null);
  const [blockFor, setBlockFor] = useState<AppUser | null>(null);

  useDocumentMeta({ title: 'إدارة الطلاب', description: 'البحث عن الطلاب وإدارة حساباتهم.', noIndex: true });

  const fetcher = useCallback(
    (cursor: unknown[] | null) => (term ? searchStudents(term, cursor, ADMIN_PAGE_SIZE) : getStudentsPage(cursor, ADMIN_PAGE_SIZE)),
    [term],
  );
  const page = useCursorPagination<AppUser>(fetcher, [term]);
  const { data: courses } = useAsync<Course[]>(getAllCourses, []);

  const handleBlock = async () => {
    if (!blockFor) return;
    setBusyId(blockFor.uid);
    try {
      await setUserBlocked(blockFor.uid, !blockFor.blocked);
      toast.success(blockFor.blocked ? 'تم إلغاء حظر الطالب.' : 'تم حظر الطالب.');
      setBlockFor(null);
      page.reload();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر تحديث حالة الطالب.'));
    } finally {
      setBusyId(null);
    }
  };


  const handlePhoneVerification = async (student: AppUser, status: 'verified' | 'rejected') => {
    if (!adminProfile) return;
    setBusyId(student.uid);
    try {
      await setStudentPhoneVerification(student.uid, status, adminProfile.uid);
      toast.success(status === 'verified' ? 'تم تأكيد رقم الطالب.' : 'تم تسجيل أن الرقم غير مطابق.');
      page.reload();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر تحديث حالة الرقم.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleResetDevice = async () => {
    if (!resetFor) return;
    setBusyId(resetFor.uid);
    try {
      await resetUserDevice(resetFor.uid);
      toast.success('تم إعادة تعيين الجهاز. سيتمكن الطالب من الدخول من جهاز جديد.');
      setResetFor(null);
      page.reload();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر إعادة تعيين الجهاز.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black">الطلاب</h1>
        <p className="mt-1 text-sm text-muted">ابحث بالاسم أو رقم الموبايل، وأدِر الحظر والأجهزة والاشتراكات اليدوية.</p>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="ابحث بالاسم أو رقم الموبايل..."
          className="ps-10"
          aria-label="بحث عن طالب"
        />
      </div>

      {page.loading && page.items.length === 0 ? (
        <LoadingBlock rows={4} />
      ) : page.error ? (
        <ErrorState message={page.error} onRetry={page.reload} />
      ) : page.items.length === 0 ? (
        <EmptyState
          icon={<Users className="h-7 w-7" aria-hidden />}
          title={term ? 'لا توجد نتائج مطابقة' : 'لا يوجد طلاب بعد'}
          description={term ? 'جرّب اسماً آخر أو تأكد من رقم الموبايل.' : 'سيظهر الطلاب هنا بعد تسجيلهم.'}
        />
      ) : (
        <div className="space-y-4">
          {page.items.map((student) => (
            <Card key={student.uid} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-extrabold">{student.name}</h2>
                    <Badge variant="navy">{student.grade ? GRADE_SHORT_LABEL[student.grade] ?? 'الصف غير محدد' : 'الصف غير محدد'}</Badge>
                    {student.blocked && <Badge variant="danger">محظور</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-muted" dir="ltr">
                    {student.email}
                  </p>
                  <dl className="mt-3 grid gap-x-6 gap-y-1 text-xs text-muted sm:grid-cols-2">
                    <div>
                      <dt className="inline">موبايل الطالب: </dt>
                      <dd className="inline font-mono font-semibold text-fg" dir="ltr">
                        {formatPhone(student.phone)}
                      </dd>
                    </div>
                    <div>
                      <dt className="inline">موبايل ولي الأمر: </dt>
                      <dd className="inline font-mono" dir="ltr">
                        {formatPhone(student.parentPhone)}
                      </dd>
                    </div>
                    <div>
                      <dt className="inline">المحافظة: </dt>
                      <dd className="inline">{student.governorate}</dd>
                    </div>
                    <div>
                      <dt className="inline">النقاط: </dt>
                      <dd className="inline font-bold tabular text-fg">{formatNumber(student.points)}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="inline">الجهاز: </dt>
                      <dd className="inline">
                        {student.deviceLabel ?? 'غير مسجّل'} {student.deviceUpdatedAt ? `• ${formatDateTime(student.deviceUpdatedAt)}` : ''}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-surface-2 p-3">
                      <dt className="text-xs text-muted">تأكيد الرقم على واتساب</dt>
                      <dd className="mt-1 flex flex-wrap items-center gap-2 text-sm font-bold">
                        {student.phoneStatus === 'verified' ? (
                          <Badge variant="success">
                            مؤكد{student.phoneVerifiedAt ? ` • ${formatDateTime(student.phoneVerifiedAt)}` : ''}
                          </Badge>
                        ) : student.phoneStatus === 'rejected' ? (
                          <Badge variant="danger">مرفوض</Badge>
                        ) : (
                          <Badge variant="neutral">غير مؤكد</Badge>
                        )}
                        {student.verificationCode && (
                          <span className="text-xs font-bold tabular text-muted" dir="ltr">
                            {student.verificationCode}
                          </span>
                        )}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="subtle" size="sm" onClick={() => setDetailsFor(student)} icon={<Eye className="h-4 w-4" aria-hidden />}>
                    التفاصيل
                  </Button>
                  <Button variant="gold" size="sm" onClick={() => setEnrollFor(student)} icon={<PlusCircle className="h-4 w-4" aria-hidden />}>
                    تفعيل كورس
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setResetFor(student)} icon={<RefreshCw className="h-4 w-4" aria-hidden />}>
                    إعادة تعيين الجهاز
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    loading={busyId === student.uid}
                    onClick={() => void handlePhoneVerification(student, 'verified')}
                    icon={<CheckCircle2 className="h-4 w-4" aria-hidden />}
                  >
                    تأكيد الرقم
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-amber-700 dark:text-amber-300"
                    loading={busyId === student.uid}
                    onClick={() => void handlePhoneVerification(student, 'rejected')}
                    icon={<MessageCircle className="h-4 w-4" aria-hidden />}
                  >
                    رفض الرقم
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className={student.blocked ? 'text-emerald-600' : 'text-red-600'}
                    onClick={() => setBlockFor(student)}
                    icon={student.blocked ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <Ban className="h-4 w-4" aria-hidden />}
                  >
                    {student.blocked ? 'إلغاء الحظر' : 'حظر'}
                  </Button>
                </div>
              </div>
            </Card>
          ))}
          <Pagination pageNumber={page.pageNumber} hasPrev={page.hasPrev} hasNext={page.hasNext} onPrev={page.prev} onNext={page.next} loading={page.loading} />
        </div>
      )}

      {detailsFor && <StudentDetailsModal student={detailsFor} onClose={() => setDetailsFor(null)} />}

      {enrollFor && courses && (
        <EnrollModal
          student={enrollFor}
          courses={courses}
          onClose={() => setEnrollFor(null)}
          onDone={() => {
            setEnrollFor(null);
            page.reload();
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(resetFor)}
        onClose={() => setResetFor(null)}
        onConfirm={() => void handleResetDevice()}
        title="إعادة تعيين الجهاز؟"
        description={`سيتم إخراج «${resetFor?.name ?? ''}» من جهازه الحالي، وسيتمكن من تسجيل الدخول من جهاز جديد مرة واحدة.`}
        confirmLabel="إعادة تعيين"
        loading={busyId === resetFor?.uid}
      />

      <ConfirmDialog
        open={Boolean(blockFor)}
        onClose={() => setBlockFor(null)}
        onConfirm={() => void handleBlock()}
        title={blockFor?.blocked ? 'إلغاء حظر الطالب؟' : 'حظر الطالب؟'}
        description={
          blockFor?.blocked
            ? 'سيتمكن الطالب من تسجيل الدخول مرة أخرى.'
            : `سيتم إخراج «${blockFor?.name ?? ''}» فوراً ومنعه من الدخول حتى إلغاء الحظر.`
        }
        confirmLabel={blockFor?.blocked ? 'إلغاء الحظر' : 'حظر'}
        variant={blockFor?.blocked ? 'primary' : 'danger'}
        loading={busyId === blockFor?.uid}
      />
    </div>
  );
}

function EnrollModal({
  student,
  courses,
  onClose,
  onDone,
}: {
  student: AppUser;
  courses: Course[];
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const course = useMemo(() => courses.find((item) => item.id === courseId) ?? null, [courses, courseId]);

  const activate = async () => {
    if (!course) return;
    setBusy(true);
    try {
      const subscription = await activateSubscription({
        user: student,
        course,
        source: 'manual',
        paymentRequestId: null,
      });
      toast.success(`تم تفعيل ${course.title} حتى ${formatDate(subscription.endAt)}.`);
      emitStatsRefresh();
      onDone();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر تفعيل الكورس.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="تفعيل كورس يدوياً"
      description={`${student.name} — يُستخدم عند سداد الاشتراك نقداً في السنتر.`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            إلغاء
          </Button>
          <Button variant="gold" onClick={() => void activate()} loading={busy} disabled={!course}>
            تفعيل الآن
          </Button>
        </>
      }
    >
      <Field label="اختر الكورس" htmlFor="enroll-course" required>
        <Select id="enroll-course" value={courseId} onChange={(event) => setCourseId(event.target.value)}>
          {courses.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title} — {formatCurrency(item.price)}
            </option>
          ))}
        </Select>
      </Field>
      {course && (
        <Alert variant="info" className="mt-4 p-3">
          مدة الاشتراك: {course.subscriptionType === 'monthly' ? 'شهر واحد' : `${course.durationMonths} شهور`} من تاريخ التفعيل. إذا كان للطالب اشتراك نشط سيتم تمديده.
        </Alert>
      )}
    </Modal>
  );
}

function StudentDetailsModal({ student, onClose }: { student: AppUser; onClose: () => void }) {
  const { data, loading, error } = useAsync(async () => {
    const [subscriptions, payments, attempts] = await Promise.all([
      getStudentSubscriptions(student.uid),
      getStudentPayments(student.uid),
      getStudentAttempts(student.uid),
    ]);
    return { subscriptions, payments, attempts };
  }, [student.uid]);

  return (
    <Modal
      open
      onClose={onClose}
      title={student.name}
      description={`${student.grade ? GRADE_SHORT_LABEL[student.grade] ?? 'الصف غير محدد' : 'الصف غير محدد'} • ${student.governorate || 'المحافظة غير محددة'}`}
      size="lg"
    >
      {loading ? (
        <LoadingBlock rows={3} />
      ) : error ? (
        <ErrorState message={error} />
      ) : !data ? (
        <EmptyState title="لا توجد بيانات" description="لم يُسجَّل لهذا الطالب أي نشاط بعد." />
      ) : (
        <div className="space-y-6">
          <section>
            <h3 className="text-sm font-extrabold">الاشتراكات ({data.subscriptions.length})</h3>
            {data.subscriptions.length === 0 ? (
              <p className="mt-2 text-sm text-muted">لا توجد اشتراكات.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {data.subscriptions.map((subscription: Subscription) => (
                  <li key={subscription.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3.5 py-2.5 text-sm">
                    <span className="font-semibold">{subscription.courseTitle}</span>
                    <span className="text-xs text-muted">حتى {formatDate(subscription.endAt)}</span>
                    <Badge variant={subscription.status === 'active' ? 'success' : 'neutral'}>{subscription.status === 'active' ? 'نشط' : 'منتهي'}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3 className="text-sm font-extrabold">طلبات الدفع ({data.payments.length})</h3>
            {data.payments.length === 0 ? (
              <p className="mt-2 text-sm text-muted">لا توجد طلبات دفع.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {data.payments.slice(0, 6).map((payment: PaymentRequest) => (
                  <li key={payment.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3.5 py-2.5 text-sm">
                    <span className="font-semibold">{payment.courseTitle}</span>
                    <span className="text-xs text-muted">{formatCurrency(payment.amount)}</span>
                    <Badge variant={payment.status === 'approved' ? 'success' : payment.status === 'rejected' ? 'danger' : 'warning'}>
                      {PAYMENT_STATUS_LABEL[payment.status]}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3 className="text-sm font-extrabold">نتائج الامتحانات ({data.attempts.length})</h3>
            {data.attempts.length === 0 ? (
              <p className="mt-2 text-sm text-muted">لم يسلّم أي امتحان بعد.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {data.attempts.slice(0, 8).map((attempt: ExamAttempt) => (
                  <li key={attempt.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3.5 py-2.5 text-sm">
                    <span className="font-semibold">محاولة {attempt.attemptNumber}</span>
                    <span className="text-xs text-muted">{formatDateTime(attempt.submittedAt)}</span>
                    <Badge variant={attempt.passed ? 'success' : 'danger'}>{attempt.scorePercent}%</Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="flex items-center gap-2 rounded-xl bg-surface-2 p-3 text-xs text-muted">
            <Smartphone className="h-4 w-4 shrink-0" aria-hidden />
            الجهاز المسجّل: {student.deviceLabel ?? 'غير مسجّل'}
          </div>
        </div>
      )}
    </Modal>
  );
}
