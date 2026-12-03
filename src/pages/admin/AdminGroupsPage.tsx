import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CheckCircle2,
  Copy,
  Edit3,
  GraduationCap,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Unlock,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import {
  addGroupMember,
  createGroup,
  createSession,
  deleteGroup,
  getGroupMembers,
  getGroupRecords,
  getGroups,
  getSessionCode,
  getSessions,
  regenerateSessionCode,
  removeGroupMember,
  setSessionOpen,
  updateGroup,
  type GroupInput,
} from '@/services/attendance';
import { searchStudents } from '@/services/admin';
import { GRADE_SHORT_LABEL } from '@/lib/constants';
import { groupSchema, sessionSchema, type GroupValues } from '@/lib/validation';
import { useAsync, useDebouncedValue } from '@/hooks/useAsync';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { Alert, Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Field, Input, LoadingBlock, Modal, Select, Switch, Tabs, Textarea } from '@/components/ui';
import { cn, formatDate, formatDateTime } from '@/lib/utils';
import { getErrorMessage } from '@/lib/errors';
import type { AppUser, AttendanceRecord, AttendanceSession, Group, GroupMember } from '@/types/models';

function GroupModal({
  open,
  group,
  onClose,
  onSaved,
}: {
  open: boolean;
  group: Group | null;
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
  } = useForm<GroupValues>({
    resolver: zodResolver(groupSchema),
    defaultValues: { name: '', grade: 'third', schedule: '', description: '', active: true },
  });

  const active = watch('active');

  useEffect(() => {
    reset(
      group
        ? { name: group.name, grade: group.grade, schedule: group.schedule, description: group.description, active: group.active }
        : { name: '', grade: 'third', schedule: '', description: '', active: true },
    );
  }, [group, open, reset]);

  const onSubmit = async (values: GroupValues) => {
    const input: GroupInput = values;
    try {
      if (group) {
        await updateGroup(group.id, input);
        toast.success('تم تعديل المجموعة.');
      } else {
        await createGroup(input);
        toast.success('تم إنشاء المجموعة.');
      }
      onSaved();
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر حفظ المجموعة.'));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={group ? 'تعديل المجموعة' : 'مجموعة جديدة'}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
            إلغاء
          </Button>
          <Button variant="gold" onClick={handleSubmit(onSubmit)} loading={isSubmitting}>
            حفظ
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field label="اسم المجموعة" error={errors.name?.message} required htmlFor="group-name">
          <Input id="group-name" placeholder="مثال: مجموعة السبت 4 العصر" invalid={Boolean(errors.name)} {...register('name')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="الصف الدراسي" error={errors.grade?.message} required htmlFor="group-grade">
            <Select id="group-grade" {...register('grade')}>
              <option value="first">الصف الأول الثانوي</option>
              <option value="second">الصف الثاني الثانوي</option>
              <option value="third">الصف الثالث الثانوي</option>
            </Select>
          </Field>
          <Field label="الموعد" error={errors.schedule?.message} required htmlFor="group-schedule">
            <Input id="group-schedule" placeholder="السبت والثلاثاء 4 عصراً" invalid={Boolean(errors.schedule)} {...register('schedule')} />
          </Field>
        </div>
        <Field label="وصف مختصر" error={errors.description?.message} htmlFor="group-description">
          <Textarea id="group-description" rows={2} {...register('description')} />
        </Field>
        <Switch checked={active} onChange={(value) => setValue('active', value, { shouldDirty: true })} label="مجموعة نشطة" />
      </form>
    </Modal>
  );
}

function SessionModal({ group, onClose, onCreated }: { group: Group; onClose: () => void; onCreated: () => void }) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const create = async () => {
    const parsed = sessionSchema.safeParse({ title, date });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'أكمل البيانات.');
      return;
    }
    setBusy(true);
    try {
      const result = await createSession(group, parsed.data.title, new Date(`${parsed.data.date}T12:00:00`));
      toast.success(`تم إنشاء الحصة. كود الحضور: ${result.code}`);
      onCreated();
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, 'تعذّر إنشاء الحصة.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="حصة جديدة"
      description={`${group.name} — سيتم توليد كود حضور عشوائي من 8 حروف وأرقام.`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            إلغاء
          </Button>
          <Button variant="gold" onClick={() => void create()} loading={busy}>
            إنشاء الحصة
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="عنوان الحصة" error={error ?? undefined} required htmlFor="session-title">
          <Input id="session-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="مثال: حصة السبت 4 العصر" invalid={Boolean(error)} />
        </Field>
        <Field label="تاريخ الحصة" required htmlFor="session-date">
          <Input id="session-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

export default function AdminGroupsPage() {
  const toast = useToast();
  const { data: groups, loading, error, reload } = useAsync<Group[]>(getGroups, []);
  const [selectedId, setSelectedId] = useState<string>('');
  const [tab, setTab] = useState<'members' | 'sessions' | 'report'>('members');
  const [groupModal, setGroupModal] = useState<{ open: boolean; group: Group | null }>({ open: false, group: null });
  const [deleting, setDeleting] = useState<Group | null>(null);
  const [sessionModal, setSessionModal] = useState(false);
  const [busy, setBusy] = useState(false);

  useDocumentMeta({ title: 'مجموعات السنتر', description: 'إدارة المجموعات والحضور.', noIndex: true });

  useEffect(() => {
    if (groups && groups.length > 0 && !groups.some((group) => group.id === selectedId)) {
      setSelectedId(groups[0].id);
    }
  }, [groups, selectedId]);

  const selected = groups?.find((group) => group.id === selectedId) ?? null;

  const details = useAsync(async () => {
    if (!selected) return null;
    const [members, sessions, records] = await Promise.all([
      getGroupMembers(selected.id),
      getSessions(selected.id),
      getGroupRecords(selected.id),
    ]);
    const codes: Record<string, string> = {};
    await Promise.all(
      sessions.slice(0, 30).map(async (session) => {
        const code = await getSessionCode(session.id);
        if (code) codes[session.id] = code;
      }),
    );
    return { members, sessions, records, codes };
  }, [selected?.id]);

  const handleDeleteGroup = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await deleteGroup(deleting.id);
      toast.success('تم حذف المجموعة.');
      setDeleting(null);
      setSelectedId('');
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err, 'تعذّر حذف المجموعة.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">مجموعات السنتر</h1>
          <p className="mt-1 text-sm text-muted">أنشئ المجموعات، وأضف الطلاب، وولّد كود حضور لكل حصة.</p>
        </div>
        <Button variant="gold" onClick={() => setGroupModal({ open: true, group: null })} icon={<Plus className="h-4 w-4" aria-hidden />}>
          مجموعة جديدة
        </Button>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && !groups ? (
        <LoadingBlock rows={3} />
      ) : !groups || groups.length === 0 ? (
        <EmptyState
          icon={<GraduationCap className="h-7 w-7" aria-hidden />}
          title="لا توجد مجموعات"
          description="أنشئ أول مجموعة (مثال: مجموعة السبت 4 العصر) ثم أضف الطلاب إليها."
        />
      ) : (
        <div className="grid gap-6 xl:grid-cols-12">
          <div className="space-y-3 xl:col-span-4">
            {groups.map((group) => (
              <button
                key={group.id}
                type="button"
                onClick={() => setSelectedId(group.id)}
                className={cn(
                  'block w-full rounded-2xl border p-4 text-start transition-all',
                  group.id === selectedId ? 'border-accent bg-gold-50 shadow-sm dark:bg-gold-500/10' : 'border-line bg-surface hover:border-accent/50',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="truncate text-sm font-extrabold">{group.name}</h2>
                  <Badge variant={group.active ? 'success' : 'neutral'}>{group.active ? 'نشطة' : 'متوقفة'}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted">{group.schedule}</p>
                <p className="mt-1 text-xs text-muted">{GRADE_SHORT_LABEL[group.grade]}</p>
              </button>
            ))}
          </div>

          <div className="xl:col-span-8">
            {selected ? (
              <Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-extrabold">{selected.name}</h2>
                    <p className="mt-1 text-sm text-muted">{selected.description || selected.schedule}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="sm" onClick={() => setGroupModal({ open: true, group: selected })} aria-label="تعديل المجموعة">
                      <Edit3 className="h-4 w-4" aria-hidden />
                    </Button>
                    <Button variant="ghost" size="sm" className="text-red-500" onClick={() => setDeleting(selected)} aria-label="حذف المجموعة">
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                </div>

                <Tabs
                  className="mt-4"
                  items={[
                    { value: 'members', label: 'الأعضاء', count: details.data?.members.length, icon: <Users className="h-4 w-4" aria-hidden /> },
                    { value: 'sessions', label: 'الحصص وكود الحضور', count: details.data?.sessions.length },
                    { value: 'report', label: 'تقرير الحضور' },
                  ]}
                  value={tab}
                  onChange={(value) => setTab(value as typeof tab)}
                />

                <div className="mt-5">
                  {details.loading && !details.data ? (
                    <LoadingBlock rows={3} />
                  ) : details.error ? (
                    <ErrorState message={details.error} onRetry={details.reload} />
                  ) : details.data ? (
                    tab === 'members' ? (
                      <MembersTab group={selected} members={details.data.members} onChanged={details.reload} />
                    ) : tab === 'sessions' ? (
                      <SessionsTab
                        group={selected}
                        sessions={details.data.sessions}
                        codes={details.data.codes}
                        records={details.data.records}
                        onChanged={details.reload}
                        onCreate={() => setSessionModal(true)}
                      />
                    ) : (
                      <ReportTab members={details.data.members} sessions={details.data.sessions} records={details.data.records} />
                    )
                  ) : null}
                </div>
              </Card>
            ) : (
              <EmptyState title="اختر مجموعة" description="اختر مجموعة من القائمة لعرض أعضائها وحصصها." />
            )}
          </div>
        </div>
      )}

      {groupModal.open && <GroupModal open={groupModal.open} group={groupModal.group} onClose={() => setGroupModal({ open: false, group: null })} onSaved={reload} />}

      {sessionModal && selected && <SessionModal group={selected} onClose={() => setSessionModal(false)} onCreated={details.reload} />}

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => void handleDeleteGroup()}
        title="حذف المجموعة؟"
        description={`سيتم حذف «${deleting?.name ?? ''}» وأعضائها وحصصها وسجلات الحضور الخاصة بها.`}
        confirmLabel="حذف"
        variant="danger"
        loading={busy}
      />
    </div>
  );
}

function MembersTab({ group, members, onChanged }: { group: Group; members: GroupMember[]; onChanged: () => void }) {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const term = useDebouncedValue(search.trim(), 350);
  const [results, setResults] = useState<AppUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!term) {
      setResults([]);
      return;
    }
    let active = true;
    setSearching(true);
    void searchStudents(term, null, 8)
      .then((page) => {
        if (active) setResults(page.items);
      })
      .catch(() => {
        if (active) setResults([]);
      })
      .finally(() => {
        if (active) setSearching(false);
      });
    return () => {
      active = false;
    };
  }, [term]);

  const memberIds = useMemo(() => new Set(members.map((member) => member.uid)), [members]);

  const add = async (user: AppUser) => {
    setBusyId(user.uid);
    try {
      await addGroupMember(group, user);
      toast.success(`تمت إضافة ${user.name}.`);
      onChanged();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر إضافة الطالب.'));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (member: GroupMember) => {
    setBusyId(member.uid);
    try {
      await removeGroupMember(group.id, member.uid);
      toast.success('تم حذف الطالب من المجموعة.');
      onChanged();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر حذف الطالب.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <div className="relative">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="ابحث عن طالب بالاسم أو الموبايل لإضافته..."
            className="ps-10"
            aria-label="بحث عن طالب"
          />
        </div>
        {term && (
          <div className="mt-2 rounded-2xl border border-line p-2">
            {searching ? (
              <p className="p-3 text-center text-xs text-muted">جاري البحث...</p>
            ) : results.length === 0 ? (
              <p className="p-3 text-center text-xs text-muted">لا توجد نتائج مطابقة.</p>
            ) : (
              <ul className="divide-y divide-line">
                {results.map((user) => (
                  <li key={user.uid} className="flex items-center justify-between gap-3 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold">{user.name}</p>
                      <p className="text-xs text-muted" dir="ltr">
                        {user.phone}
                      </p>
                    </div>
                    {memberIds.has(user.uid) ? (
                      <Badge variant="success">عضو</Badge>
                    ) : (
                      <Button variant="gold" size="sm" loading={busyId === user.uid} onClick={() => void add(user)} icon={<UserPlus className="h-4 w-4" aria-hidden />}>
                        إضافة
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {members.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">لا يوجد طلاب في هذه المجموعة. ابحث بالأعلى لإضافة طالب.</p>
      ) : (
        <ul className="divide-y divide-line rounded-2xl border border-line">
          {members.map((member) => (
            <li key={member.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{member.userName}</p>
                <p className="text-xs text-muted" dir="ltr">
                  {member.userPhone}
                </p>
              </div>
              <Button variant="ghost" size="sm" className="text-red-500" loading={busyId === member.uid} onClick={() => void remove(member)} aria-label="إزالة من المجموعة">
                <UserMinus className="h-4 w-4" aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SessionsTab({
  group,
  sessions,
  codes,
  records,
  onChanged,
  onCreate,
}: {
  group: Group;
  sessions: AttendanceSession[];
  codes: Record<string, string>;
  records: AttendanceRecord[];
  onChanged: () => void;
  onCreate: () => void;
}) {
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const record of records) map.set(record.sessionId, (map.get(record.sessionId) ?? 0) + 1);
    return map;
  }, [records]);

  const toggle = async (session: AttendanceSession) => {
    setBusyId(session.id);
    try {
      await setSessionOpen(session.id, !session.isOpen);
      toast.success(session.isOpen ? 'تم إغلاق الحصة.' : 'تم فتح الحصة.');
      onChanged();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر تحديث الحصة.'));
    } finally {
      setBusyId(null);
    }
  };

  const regenerate = async (session: AttendanceSession) => {
    setBusyId(session.id);
    try {
      const code = await regenerateSessionCode(session.id);
      toast.success(`تم توليد كود جديد: ${code}`);
      onChanged();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر توليد كود جديد.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">افتح الحصة ليتمكن الطلاب من تسجيل الحضور بالكود.</p>
        <Button variant="gold" size="sm" onClick={onCreate} icon={<Plus className="h-4 w-4" aria-hidden />}>
          حصة جديدة
        </Button>
      </div>

      {sessions.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">لا توجد حصص بعد.</p>
      ) : (
        <ul className="space-y-3">
          {sessions.map((session) => {
            const code = codes[session.id];
            return (
              <li key={session.id} className="rounded-2xl border border-line p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-extrabold">{session.title}</h3>
                      <Badge variant={session.isOpen ? 'success' : 'neutral'}>{session.isOpen ? 'مفتوحة' : 'مغلقة'}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {formatDate(session.sessionDate)} • حضر {counts.get(session.id) ?? 0} طالب
                    </p>
                  </div>

                  {code && (
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-3 py-2 font-mono text-lg font-black tracking-[0.3em] text-gold-300" dir="ltr">
                        <KeyRound className="h-4 w-4" aria-hidden />
                        {code}
                      </span>
                      <Button
                        variant="subtle"
                        size="sm"
                        onClick={() => {
                          void navigator.clipboard
                            ?.writeText(code)
                            .then(() => toast.success('تم نسخ الكود.'))
                            .catch(() => toast.error('تعذّر النسخ.'));
                        }}
                        aria-label="نسخ الكود"
                      >
                        <Copy className="h-4 w-4" aria-hidden />
                      </Button>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
                  <Button variant="outline" size="sm" loading={busyId === session.id} onClick={() => void toggle(session)} icon={session.isOpen ? <Lock className="h-4 w-4" aria-hidden /> : <Unlock className="h-4 w-4" aria-hidden />}>
                    {session.isOpen ? 'إغلاق الحصة' : 'فتح الحصة'}
                  </Button>
                  <Button variant="ghost" size="sm" loading={busyId === session.id} onClick={() => void regenerate(session)} icon={<RefreshCw className="h-4 w-4" aria-hidden />}>
                    كود جديد
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Alert variant="info" className="p-3">
        <span className="text-xs">
          اعرض الكود على شاشة السنتر أو اكتبه على السبورة. الكود يعمل فقط لأعضاء مجموعة «{group.name}» وأثناء فتح الحصة.
        </span>
      </Alert>
    </div>
  );
}

function ReportTab({ members, sessions, records }: { members: GroupMember[]; sessions: AttendanceSession[]; records: AttendanceRecord[] }) {
  const perStudent = useMemo(() => {
    const map = new Map<string, number>();
    for (const record of records) map.set(record.uid, (map.get(record.uid) ?? 0) + 1);
    return map;
  }, [records]);

  const perSession = useMemo(() => {
    const map = new Map<string, AttendanceRecord[]>();
    for (const record of records) {
      const list = map.get(record.sessionId) ?? [];
      list.push(record);
      map.set(record.sessionId, list);
    }
    return map;
  }, [records]);

  if (sessions.length === 0) {
    return <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">لا توجد حصص لإنشاء تقرير.</p>;
  }

  return (
    <div className="space-y-6">
      <section>
        <h3 className="text-sm font-extrabold">حضور الطلاب ({members.length})</h3>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-line">
          <table className="w-full text-sm">
            <thead className="border-b border-line bg-surface-2/60 text-xs text-muted">
              <tr>
                <th className="px-4 py-2.5 text-start font-bold">الطالب</th>
                <th className="px-4 py-2.5 text-start font-bold">عدد مرات الحضور</th>
                <th className="px-4 py-2.5 text-start font-bold">النسبة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {members.map((member) => {
                const count = perStudent.get(member.uid) ?? 0;
                const percent = Math.round((count / sessions.length) * 100);
                return (
                  <tr key={member.id}>
                    <td className="px-4 py-2.5 font-semibold">{member.userName}</td>
                    <td className="px-4 py-2.5 tabular">
                      {count} / {sessions.length}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant={percent >= 75 ? 'success' : percent >= 50 ? 'warning' : 'danger'}>{percent}%</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h3 className="text-sm font-extrabold">الحصص ({sessions.length})</h3>
        <ul className="mt-3 space-y-2">
          {sessions.map((session) => {
            const attendees = perSession.get(session.id) ?? [];
            return (
              <li key={session.id} className="rounded-xl border border-line p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold">{session.title}</p>
                  <span className="text-xs text-muted">
                    {formatDate(session.sessionDate)} • {attendees.length} من {members.length}
                  </span>
                </div>
                {attendees.length > 0 && (
                  <p className="mt-2 flex flex-wrap gap-1.5">
                    {attendees.map((record) => (
                      <span key={record.id} className="inline-flex items-center gap-1 rounded-lg bg-surface-2 px-2 py-1 text-[11px]">
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden />
                        {record.userName}
                        <span className="text-muted">({formatDateTime(record.createdAt)})</span>
                      </span>
                    ))}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
