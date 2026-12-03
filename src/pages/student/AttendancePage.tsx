import { useState } from 'react';
import { CalendarDays, CheckCircle2, KeyRound, UserCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { getMyAttendance, getMyGroups, getOpenSessions, submitAttendanceCode } from '@/services/attendance';
import { useAsync } from '@/hooks/useAsync';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { Alert, Badge, Button, Card, EmptyState, ErrorState, Input, PageLoader } from '@/components/ui';
import { GRADE_SHORT_LABEL } from '@/lib/constants';
import { formatDate, formatDateTime } from '@/lib/utils';
import { getErrorMessage } from '@/lib/errors';
import type { AttendanceRecord, AttendanceSession, Group, GroupMember } from '@/types/models';

interface AttendanceData {
  groups: Array<{ group: Group; membership: GroupMember }>;
  sessions: AttendanceSession[];
  records: AttendanceRecord[];
}

export default function AttendancePage() {
  const { profile } = useAuth();
  const toast = useToast();
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  useDocumentMeta({ title: 'تسجيل الحضور', description: 'سجّل حضورك في مجموعات السنتر بكود الحصة.', noIndex: true });

  const { data, loading, error, reload } = useAsync<AttendanceData>(async () => {
    if (!profile) throw new Error('سجّل الدخول أولاً.');
    const [groups, records] = await Promise.all([getMyGroups(profile.uid), getMyAttendance(profile.uid)]);
    const sessions = await getOpenSessions(groups.map((entry) => entry.group.id));
    return { groups, sessions, records };
  }, [profile?.uid]);

  if (loading && !data) return <PageLoader label="جاري تحميل بيانات الحضور..." />;
  if (error || !data || !profile) {
    return (
      <div className="container-app py-12">
        <ErrorState message={error ?? 'تعذّر تحميل البيانات.'} onRetry={reload} />
      </div>
    );
  }

  const attendedIds = new Set(data.records.map((record) => record.sessionId));

  const submit = async (session: AttendanceSession) => {
    const code = (codes[session.id] ?? '').trim().toUpperCase();
    if (!/^[A-Z0-9]{6,12}$/.test(code)) {
      toast.error('كود الحضور مكوّن من 6 حروف أو أرقام على الأقل.');
      return;
    }
    setBusyId(session.id);
    try {
      await submitAttendanceCode(session, profile, code);
      toast.success('تم تسجيل حضورك بنجاح.');
      setCodes((current) => ({ ...current, [session.id]: '' }));
      setTimeout(reload, 800);
    } catch (err) {
      const message = getErrorMessage(err);
      toast.error(
        message.includes('صلاحية')
          ? 'تعذّر تسجيل الحضور. تأكد من صحة الكود وأن الحصة ما زالت مفتوحة.'
          : message,
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="container-app max-w-4xl space-y-6 py-8 sm:py-10">
      <div>
        <h1 className="text-xl font-black sm:text-2xl">تسجيل الحضور</h1>
        <p className="mt-1 text-sm text-muted">أدخل كود الحصة الذي يعلنه المستر أثناء الحصة لتأكيد حضورك والحصول على نقاط.</p>
      </div>

      {/* الحصص المفتوحة */}
      <section>
        <h2 className="mb-3 text-base font-extrabold">الحصص المفتوحة الآن</h2>
        {data.sessions.length === 0 ? (
          <EmptyState icon={<CalendarDays className="h-7 w-7" aria-hidden />} title="لا توجد حصص مفتوحة الآن" description="سيظهر هنا كود الحصة فور فتحها من قِبل المستر." />
        ) : (
          <div className="space-y-3">
            {data.sessions.map((session) => {
              const attended = attendedIds.has(session.id);
              return (
                <Card key={session.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <Badge variant="gold">{session.groupName}</Badge>
                      <h3 className="mt-2 text-base font-extrabold">{session.title}</h3>
                      <p className="mt-1 text-xs text-muted">{formatDate(session.sessionDate)}</p>
                    </div>
                    {attended ? (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-200">
                        <CheckCircle2 className="h-4 w-4" aria-hidden />
                        تم تسجيل حضورك
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
                        <KeyRound className="h-4 w-4" aria-hidden />
                        الحصة مفتوحة
                      </span>
                    )}
                  </div>

                  {!attended && (
                    <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                      <Input
                        type="text"
                        inputMode="text"
                        autoCapitalize="characters"
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                        dir="ltr"
                        maxLength={12}
                        placeholder="A7K2M9QX"
                        value={codes[session.id] ?? ''}
                        onChange={(event) =>
                          setCodes((current) => ({
                            ...current,
                            [session.id]: event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12),
                          }))
                        }
                        className="text-center font-mono text-lg tracking-[0.3em]"
                        aria-label={`كود الحضور لحصة ${session.title}`}
                      />
                      <Button variant="gold" loading={busyId === session.id} onClick={() => void submit(session)} icon={<UserCheck className="h-4 w-4" aria-hidden />}>
                        تسجيل الحضور
                      </Button>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* مجموعاتي */}
      <section>
        <h2 className="mb-3 text-base font-extrabold">مجموعاتي</h2>
        {data.groups.length === 0 ? (
          <Alert variant="info">لست عضواً في أي مجموعة سنتر. يضيفك المستر إلى مجموعتك عند حضورك.</Alert>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {data.groups.map(({ group }) => (
              <Card key={group.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold">{group.name}</h3>
                    <p className="mt-1 text-xs text-muted">{group.schedule}</p>
                  </div>
                  <Badge variant="navy">{GRADE_SHORT_LABEL[group.grade]}</Badge>
                </div>
                {group.description && <p className="mt-2 text-xs leading-relaxed text-muted">{group.description}</p>}
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* السجل */}
      <section>
        <h2 className="mb-3 text-base font-extrabold">سجل الحضور</h2>
        {data.records.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">لم تسجّل أي حضور بعد.</p>
        ) : (
          <Card className="overflow-hidden">
            <ul className="divide-y divide-line">
              {data.records.map((record) => (
                <li key={record.id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{record.sessionTitle}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {record.groupName} • {formatDateTime(record.createdAt)}
                    </p>
                  </div>
                  <Badge variant={record.points > 0 ? 'success' : 'neutral'}>{record.points > 0 ? `+${record.points} نقطة` : 'قيد التأكيد'}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>
    </div>
  );
}
