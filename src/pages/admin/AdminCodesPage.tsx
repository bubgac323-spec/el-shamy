import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Download, KeyRound, Printer, Search, Trash2, Wand2 } from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { countCodes, deleteCode, formatCode, generateCodes, getCodesPage } from '@/services/codes';
import { getAllCourses } from '@/services/courses';
import { ACTIVATION_CODE_MAX_DAYS, ACTIVATION_CODES_MAX_BATCH, ACTIVATION_CODE_DURATIONS, ADMIN_PAGE_SIZE } from '@/lib/constants';
import { useAsync, useCursorPagination, useDebouncedValue } from '@/hooks/useAsync';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { useAuth } from '@/contexts/AuthContext';
import { Alert, Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Field, Input, LoadingBlock, Pagination, Select, Tabs } from '@/components/ui';
import { formatDate, formatDateTime, formatNumber } from '@/lib/utils';
import { getErrorMessage } from '@/lib/errors';
import type { ActivationCode, Course } from '@/types/models';

type StatusTab = 'unused' | 'used' | 'all';

const TAB_ITEMS = [
  { value: 'unused', label: 'غير مستخدمة' },
  { value: 'used', label: 'مستخدمة' },
  { value: 'all', label: 'الكل' },
];

/** آخر لحظة في اليوم المختار — كي يظل الكود صالحاً حتى نهاية اليوم */
function endOfDay(value: string): Date | null {
  if (!value) return null;
  const date = new Date(`${value}T23:59:59.999`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** CSV آمن: BOM + CRLF + اقتباس الفواصل/الأسطر + حماية من صيغ Excel */
function toCsv(rows: (string | number | null)[][]): string {
  const escape = (cell: string | number | null) => {
    let text = cell === null || cell === undefined ? '' : String(cell);
    // الخلايا التي تبدأ بـ = + - @ تُنفَّذ كمعادلة في Excel — نحميها بشرطة عليا
    if (/^[=+\-@]/.test(text)) text = `'${text}`;
    if (/[",\r\n]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
    return text;
  };
  return `\uFEFF${rows.map((row) => row.map(escape).join(',')).join('\r\n')}\r\n`;
}

function downloadFile(name: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function todayStamp(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export default function AdminCodesPage() {
  const toast = useToast();
  const { profile } = useAuth();

  useDocumentMeta({ title: 'أكواد التفعيل', description: 'توليد وطباعة أكواد تفعيل الكورسات.', noIndex: true });

  const { data: courses, loading: coursesLoading } = useAsync<Course[]>(getAllCourses, []);

  // ── نموذج التوليد
  const [courseId, setCourseId] = useState('');
  const [preset, setPreset] = useState<string>('30');
  const [customDays, setCustomDays] = useState('30');
  const [count, setCount] = useState('10');
  const [note, setNote] = useState('');
  const [expires, setExpires] = useState('');
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState<ActivationCode[]>([]);

  // ── القائمة
  const [tab, setTab] = useState<StatusTab>('unused');
  const [search, setSearch] = useState('');
  const term = useDebouncedValue(search.trim(), 350);
  const [deleteFor, setDeleteFor] = useState<ActivationCode | null>(null);
  const [busy, setBusy] = useState(false);
  const [counters, setCounters] = useState({ unused: 0, used: 0, total: 0 });

  const selectedCourse = useMemo(
    () => (courses ?? []).find((course) => course.id === courseId) ?? null,
    [courses, courseId],
  );

  const durationDays = preset === 'custom' ? Number(customDays) : Number(preset);

  const fetcher = useCallback(
    (cursor: unknown[] | null) => getCodesPage({ status: tab, term }, cursor, ADMIN_PAGE_SIZE),
    [tab, term],
  );
  const page = useCursorPagination<ActivationCode>(fetcher, [tab, term]);

  // العدّادات من نفس استعلام الصفحة الحالية: نقرأ كل الأكواد مرة واحدة عند تغيير التبويب/البحث
  const reloadCounters = useCallback(async () => {
    try {
      setCounters(countCodes((await getCodesPage({ status: 'all', term: '' }, null, 10_000)).items));
    } catch {
      // العدّادات تجميلية — فشلها لا يعطّل الصفحة
    }
  }, []);

  useEffect(() => {
    void reloadCounters();
  }, [reloadCounters]);

  const handleGenerate = async () => {
    if (!selectedCourse) {
      toast.error('اختر الكورس الأول.');
      return;
    }
    const days = Math.floor(durationDays);
    if (!Number.isFinite(days) || days < 1 || days > ACTIVATION_CODE_MAX_DAYS) {
      toast.error(`المدة لازم تكون من 1 إلى ${ACTIVATION_CODE_MAX_DAYS} يوم.`);
      return;
    }
    const quantity = Math.floor(Number(count));
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > ACTIVATION_CODES_MAX_BATCH) {
      toast.error(`عدد الأكواد لازم يكون من 1 إلى ${ACTIVATION_CODES_MAX_BATCH}.`);
      return;
    }
    if (!profile?.uid) return;

    setGenerating(true);
    try {
      const created = await generateCodes({
        course: selectedCourse,
        durationDays: days,
        count: quantity,
        note,
        expiresAt: endOfDay(expires),
        createdBy: profile.uid,
      });
      setGenerated(created);
      toast.success(`تم توليد ${created.length} كود.`);
      page.reload();
      void reloadCounters();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر توليد الأكواد.'));
    } finally {
      setGenerating(false);
    }
  };

  const copyAll = async () => {
    if (!generated.length) return;
    const text = generated.map((code) => formatCode(code.code)).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      toast.success('تم نسخ كل الأكواد.');
    } catch {
      toast.error('تعذّر النسخ — جرّب تنزيل CSV بدلاً من ذلك.');
    }
  };

  const exportCsv = () => {
    if (!generated.length) return;
    const rows: (string | number | null)[][] = [
      ['الكود', 'الكورس', 'المدة', 'الملاحظة', 'آخر ميعاد', 'الحالة', 'استخدمه', 'التاريخ'],
      ...generated.map((code) => [
        formatCode(code.code),
        code.courseTitle,
        `${code.durationDays} يوم`,
        code.note,
        code.expiresAt ? formatDate(code.expiresAt) : '',
        code.status === 'used' ? 'مستخدم' : 'غير مستخدم',
        code.usedByName ?? '',
        code.usedAt ? formatDateTime(code.usedAt) : '',
      ]),
    ];
    downloadFile(`codes-${todayStamp()}.csv`, toCsv(rows), 'text/csv;charset=utf-8');
  };

  const printCodes = (codes: string[]) => {
    if (!codes.length) {
      toast.error('لا توجد أكواد للطباعة.');
      return;
    }
    const params = new URLSearchParams({ codes: codes.join(',') });
    window.open(`/admin/codes/print?${params.toString()}`, '_blank', 'noopener');
  };

  const handleDelete = async () => {
    if (!deleteFor) return;
    setBusy(true);
    try {
      await deleteCode(deleteFor.id);
      toast.success('تم حذف الكود.');
      setDeleteFor(null);
      setGenerated((list) => list.filter((code) => code.id !== deleteFor.id));
      page.reload();
      void reloadCounters();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر حذف الكود.'));
    } finally {
      setBusy(false);
    }
  };

  const pageCodes = page.items.map((code) => code.code);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black">أكواد التفعيل</h1>
          <p className="mt-1 text-sm text-muted">ولّد أكواد كورس، اطبعها كوبونات، وتابع مين استخدمها.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge variant="navy">غير مستخدمة: {formatNumber(counters.unused)}</Badge>
          <Badge variant="success">مستخدمة: {formatNumber(counters.used)}</Badge>
          <Badge variant="neutral">الإجمالي: {formatNumber(counters.total)}</Badge>
        </div>
      </div>

      {/* ── توليد */}
      <Card className="p-5">
        <h2 className="flex items-center gap-2 text-base font-extrabold">
          <Wand2 className="h-5 w-5 text-gold-500" aria-hidden />
          توليد أكواد جديدة
        </h2>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="الكورس" required>
            <Select value={courseId} onChange={(event) => setCourseId(event.target.value)} disabled={coursesLoading}>
              <option value="">{coursesLoading ? 'جارٍ التحميل...' : 'اختر كورساً'}</option>
              {(courses ?? []).map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="المدة" required>
            <Select value={preset} onChange={(event) => setPreset(event.target.value)}>
              {ACTIVATION_CODE_DURATIONS.map((days: number) => (
                <option key={days} value={String(days)}>
                  {days} يوم
                </option>
              ))}
              <option value="custom">مدة مخصصة</option>
            </Select>
          </Field>

          {preset === 'custom' ? (
            <Field label="عدد الأيام" required hint={`من 1 إلى ${ACTIVATION_CODE_MAX_DAYS}`}>
              <Input
                type="number"
                min={1}
                max={ACTIVATION_CODE_MAX_DAYS}
                value={customDays}
                onChange={(event) => setCustomDays(event.target.value)}
                inputMode="numeric"
              />
            </Field>
          ) : (
            <Field label="عدد الأكواد" required hint={`حتى ${ACTIVATION_CODES_MAX_BATCH} كود في الدفعة`}>
              <Input
                type="number"
                min={1}
                max={ACTIVATION_CODES_MAX_BATCH}
                value={count}
                onChange={(event) => setCount(event.target.value)}
                inputMode="numeric"
              />
            </Field>
          )}

          {preset === 'custom' && (
            <Field label="عدد الأكواد" required hint={`حتى ${ACTIVATION_CODES_MAX_BATCH} كود في الدفعة`}>
              <Input
                type="number"
                min={1}
                max={ACTIVATION_CODES_MAX_BATCH}
                value={count}
                onChange={(event) => setCount(event.target.value)}
                inputMode="numeric"
              />
            </Field>
          )}

          <Field label="آخر ميعاد للاستخدام" hint="اختياري — الكود يظل صالحاً حتى نهاية اليوم">
            <Input type="date" value={expires} onChange={(event) => setExpires(event.target.value)} />
          </Field>

          <Field label="ملاحظة" hint="تظهر في الملف فقط — حتى 60 حرفاً">
            <Input value={note} maxLength={60} onChange={(event) => setNote(event.target.value)} placeholder="مثال: دفعة يوليو" />
          </Field>
        </div>

        {selectedCourse && !selectedCourse.published && (
          <div className="mt-4">
            <Alert variant="warning">الكورس ده مش منشور — الكود هيتولّد، لكن الطالب مش هيشوف الكورس غير بعد النشر.</Alert>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button onClick={handleGenerate} loading={generating} icon={<Wand2 className="h-4 w-4" aria-hidden />}>
            ولّد الأكواد
          </Button>
          {generated.length > 0 && (
            <>
              <Button variant="subtle" onClick={copyAll} icon={<Copy className="h-4 w-4" aria-hidden />}>
                انسخ كل الأكواد
              </Button>
              <Button variant="outline" onClick={exportCsv} icon={<Download className="h-4 w-4" aria-hidden />}>
                نزّل CSV
              </Button>
              <Button variant="outline" onClick={() => printCodes(generated.map((code) => code.code))} icon={<Printer className="h-4 w-4" aria-hidden />}>
                اطبع الأكواد دي
              </Button>
            </>
          )}
        </div>

        {generated.length > 0 && (
          <div className="mt-5 rounded-xl border border-line bg-surface-2 p-4">
            <p className="text-xs font-semibold text-muted">آخر دفعة ({generated.length} كود) — احتفظ بيها قبل ما تسيب الصفحة</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {generated.map((code) => (
                <code key={code.id} className="select-all rounded-lg bg-surface px-3 py-2 font-mono text-sm font-bold tracking-wider" dir="ltr">
                  {formatCode(code.code)}
                </code>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* ── القائمة */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs
            items={TAB_ITEMS.map((item) => ({
              ...item,
              count: item.value === 'unused' ? counters.unused : item.value === 'used' ? counters.used : counters.total,
            }))}
            value={tab}
            onChange={(value) => setTab(value as StatusTab)}
          />
          <Button
            variant="outline"
            size="sm"
            disabled={pageCodes.length === 0}
            onClick={() => printCodes(pageCodes)}
            icon={<Printer className="h-4 w-4" aria-hidden />}
          >
            اطبع اللي في الصفحة
          </Button>
        </div>

        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="ابحث بالكود أو اسم الطالب أو الملاحظة..."
            className="ps-10"
            aria-label="بحث في الأكواد"
          />
        </div>

        {page.loading && page.items.length === 0 ? (
          <LoadingBlock rows={4} />
        ) : page.error ? (
          <ErrorState message={page.error} onRetry={page.reload} />
        ) : page.items.length === 0 ? (
          <EmptyState
            icon={<KeyRound className="h-7 w-7" aria-hidden />}
            title={term ? 'لا توجد نتائج مطابقة' : 'لا توجد أكواد هنا'}
            description={term ? 'جرّب كوداً آخر أو امسح البحث.' : 'ولّد دفعة جديدة من فوق وستظهر هنا.'}
          />
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-surface-2 text-xs text-muted">
                  <tr>
                    <th className="px-3 py-3 text-start font-semibold">الكود</th>
                    <th className="px-3 py-3 text-start font-semibold">الكورس</th>
                    <th className="px-3 py-3 text-start font-semibold">المدة</th>
                    <th className="px-3 py-3 text-start font-semibold">الحالة</th>
                    <th className="px-3 py-3 text-start font-semibold">استخدمه</th>
                    <th className="px-3 py-3 text-start font-semibold">آخر ميعاد</th>
                    <th className="px-3 py-3 text-start font-semibold">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {page.items.map((code) => (
                    <tr key={code.id} className="border-t border-line">
                      <td className="px-3 py-3">
                        <code className="font-mono text-sm font-bold tracking-wider" dir="ltr">
                          {formatCode(code.code)}
                        </code>
                        {code.note && <p className="mt-1 text-xs text-muted">{code.note}</p>}
                      </td>
                      <td className="px-3 py-3 text-xs">{code.courseTitle}</td>
                      <td className="px-3 py-3 whitespace-nowrap text-xs">{code.durationDays} يوم</td>
                      <td className="px-3 py-3">
                        {code.status === 'used' ? <Badge variant="success">مستخدم</Badge> : <Badge variant="gold">غير مستخدم</Badge>}
                      </td>
                      <td className="px-3 py-3 text-xs">
                        {code.usedByName ? (
                          <>
                            <span className="font-semibold text-fg">{code.usedByName}</span>
                            {code.usedAt && <p className="mt-0.5 text-muted">{formatDateTime(code.usedAt)}</p>}
                          </>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-xs">{code.expiresAt ? formatDate(code.expiresAt) : 'بلا تاريخ'}</td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => printCodes([code.code])}
                            icon={<Printer className="h-4 w-4" aria-hidden />}
                            aria-label={`اطبع كود ${formatCode(code.code)}`}
                          />
                          {code.status === 'unused' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-red-600"
                              onClick={() => setDeleteFor(code)}
                              icon={<Trash2 className="h-4 w-4" aria-hidden />}
                              aria-label={`احذف كود ${formatCode(code.code)}`}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination pageNumber={page.pageNumber} hasPrev={page.hasPrev} hasNext={page.hasNext} onPrev={page.prev} onNext={page.next} loading={page.loading} />
          </div>
        )}
      </div>

      {deleteFor && (
        <ConfirmDialog
          open
          title="حذف الكود؟"
          description={`هيتحذف الكود ${formatCode(deleteFor.code)} نهائياً. الأكواد المستخدمة لا يمكن حذفها.`}
          confirmLabel="احذف الكود"
          variant="danger"
          loading={busy}
          onClose={() => setDeleteFor(null)}
          onConfirm={handleDelete}
        />
      )}

      <p className="text-xs text-muted">
        محتاج تطبع كوبونات كتير؟ اطبع من هنا — أو افتح{' '}
        <Link to="/admin/codes/print" className="font-semibold text-accent hover:underline">
          صفحة الطباعة
        </Link>
        .
      </p>
    </div>
  );
}
