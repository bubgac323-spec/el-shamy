import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Edit3,
  Eye,
  FileText,
  GripVertical,
  Layers,
  Loader2,
  Paperclip,
  PlayCircle,
  Link2,
  Plus,
  Trash2,
} from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import {
  createLecture,
  createSection,
  deleteLecture,
  deleteSection,
  fetchCourseBundle,
  getLectureSecret,
  reorderLectures,
  reorderSections,
  updateLecture,
  updateSection,
  type LectureInput,
} from '@/services/courses';
import { detectAttachmentType, normalizeFileUrl } from '@/services/files';
import { isFileUrl } from '@/lib/validation';
import { generateId } from '@/lib/utils';
import { extractYouTubeId, youtubeThumbnail } from '@/lib/youtube';
import { lectureSchema, sectionSchema, type LectureValues, type SectionValues } from '@/lib/validation';
import { useAsync } from '@/hooks/useAsync';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { emitStatsRefresh } from '@/lib/events';
import { Alert, Badge, Button, ButtonLink, Card, ConfirmDialog, EmptyState, ErrorState, Field, Input, LoadingBlock, Modal, Select, Switch, Textarea } from '@/components/ui';
import { cn, formatLectures, formatSections, formatVideoDuration } from '@/lib/utils';
import { UnlistedNotice } from '@/components/admin/AdminFields';
import { getErrorMessage } from '@/lib/errors';
import type { Attachment, CourseBundle, CourseSection, Lecture, LectureSecret } from '@/types/models';

/* ───────────────────────────── نافذة القسم ───────────────────────────── */

function SectionModal({
  open,
  courseId,
  section,
  onClose,
  onSaved,
}: {
  open: boolean;
  courseId: string;
  section: CourseSection | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SectionValues>({ resolver: zodResolver(sectionSchema), defaultValues: { title: '', description: '' } });

  useEffect(() => {
    reset({ title: section?.title ?? '', description: section?.description ?? '' });
  }, [section, open, reset]);

  const onSubmit = async (values: SectionValues) => {
    try {
      if (section) {
        await updateSection(courseId, section.id, values);
        toast.success('تم تعديل القسم.');
      } else {
        await createSection(courseId, values);
        toast.success('تم إضافة القسم.');
      }
      onSaved();
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر حفظ القسم.'));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={section ? 'تعديل القسم' : 'إضافة قسم جديد'}
      size="sm"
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
        <Field label="عنوان القسم" error={errors.title?.message} required htmlFor="section-title">
          <Input id="section-title" placeholder="مثال: الوحدة الأولى — القواعد" invalid={Boolean(errors.title)} {...register('title')} />
        </Field>
        <Field label="وصف مختصر" error={errors.description?.message} htmlFor="section-description">
          <Textarea id="section-description" rows={3} invalid={Boolean(errors.description)} {...register('description')} />
        </Field>
      </form>
    </Modal>
  );
}

/* ───────────────────────────── نافذة المحاضرة ───────────────────────────── */

function LectureModal({
  open,
  courseId,
  lecture,
  sections,
  onClose,
  onSaved,
}: {
  open: boolean;
  courseId: string;
  lecture: Lecture | null;
  sections: CourseSection[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [loadingSecret, setLoadingSecret] = useState(false);
  const [fetchingDuration, setFetchingDuration] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<LectureValues>({
    resolver: zodResolver(lectureSchema),
    defaultValues: { title: '', description: '', sectionId: sections[0]?.id ?? '', durationMinutes: 45, isPreview: false, videoId: '' },
  });

  const videoInput = watch('videoId');
  const previewId = extractYouTubeId(videoInput ?? '');
  const isPreview = watch('isPreview');

  /**
   * يقرأ مدة الفيديو الحقيقية من مشغّل يوتيوب مباشرةً (getDuration) بدون أي مفتاح API:
   * يُنشئ iframe مخفياً للمشغّل، ينتظر onReady، يقرأ المدة ثم يحذف الـ iframe.
   * يُرجع null لو تعذّر (فيديو خاص، شبكة، إلخ) حتى نعرض رسالة بدل رقم مخترع.
   */
  const readYouTubeDurationMinutes = useCallback(async (videoId: string): Promise<number | null> => {
    if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
    return new Promise<number | null>((resolve) => {
      const holder = document.createElement('div');
      holder.style.position = 'fixed';
      holder.style.width = '1px';
      holder.style.height = '1px';
      holder.style.opacity = '0';
      holder.style.pointerEvents = 'none';
      holder.setAttribute('aria-hidden', 'true');
      document.body.appendChild(holder);

      let settled = false;
      let player: { destroy: () => void } | null = null;
      const finish = (value: number | null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        try {
          player?.destroy();
        } catch {
          // تجاهل
        }
        holder.remove();
        resolve(value);
      };
      const timeout = window.setTimeout(() => finish(null), 12_000);

      const start = () => {
        const YT = (window as unknown as { YT?: { Player: new (el: HTMLElement, opts: unknown) => { destroy: () => void } } }).YT;
        if (!YT?.Player) {
          finish(null);
          return;
        }
        try {
          player = new YT.Player(holder, {
            videoId,
            playerVars: { autoplay: 0, controls: 0, playsinline: 1 },
            events: {
              onReady: (event: { target: { getDuration: () => number } }) => {
                const seconds = event.target.getDuration();
                finish(Number.isFinite(seconds) && seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : null);
              },
              onError: () => finish(null),
            },
          });
        } catch {
          finish(null);
        }
      };

      if ((window as unknown as { YT?: unknown }).YT) {
        start();
        return;
      }
      // أول استخدام: نحمّل سكربت واجهة يوتيوب مرة واحدة
      const existing = document.querySelector<HTMLScriptElement>('script[data-yt-iframe-api]');
      if (existing) {
        existing.addEventListener('load', start, { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.dataset.ytIframeApi = 'true';
      script.addEventListener('load', start, { once: true });
      script.addEventListener('error', () => finish(null), { once: true });
      document.head.appendChild(script);
    });
  }, []);

  const fetchDurationFromYouTube = async () => {
    const videoId = extractYouTubeId(watch('videoId') ?? '');
    if (!videoId) {
      toast.error('ضع رابط فيديو يوتيوب الصحيح أولاً.');
      return;
    }
    setFetchingDuration(true);
    try {
      const minutes = await readYouTubeDurationMinutes(videoId);
      if (!minutes) {
        toast.error('تعذّر قراءة مدة الفيديو. تأكد أن الفيديو متاح للتضمين ثم حاول مرة أخرى.');
        return;
      }
      setValue('durationMinutes', minutes, { shouldDirty: true, shouldValidate: true });
      toast.success(`تم جلب المدة: ${minutes} دقيقة.`);
    } finally {
      setFetchingDuration(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    if (!lecture) {
      reset({ title: '', description: '', sectionId: sections[0]?.id ?? '', durationMinutes: 45, isPreview: false, videoId: '' });
      return;
    }
    setLoadingSecret(true);
    void getLectureSecret(lecture.id)
      .then((secret) => {
        reset({
          title: lecture.title,
          description: lecture.description,
          sectionId: lecture.sectionId,
          durationMinutes: lecture.durationMinutes,
          isPreview: lecture.isPreview,
          videoId: secret?.videoId ?? '',
        });
      })
      .finally(() => setLoadingSecret(false));
  }, [open, lecture, sections, reset]);

  const onSubmit = async (values: LectureValues) => {
    const videoId = extractYouTubeId(values.videoId);
    if (!videoId) {
      setError('videoId', { message: 'رابط أو معرّف فيديو يوتيوب غير صحيح' });
      return;
    }
    clearErrors('videoId');
    try {
      if (lecture) {
        const secret = await getLectureSecret(lecture.id);
        const input: LectureInput = { ...values, videoId, attachments: secret?.attachments ?? [] };
        await updateLecture(courseId, lecture.id, input);
        toast.success('تم تعديل المحاضرة.');
      } else {
        await createLecture(courseId, { ...values, videoId, attachments: [] });
        toast.success('تم إضافة المحاضرة.');
      }
      onSaved();
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر حفظ المحاضرة.'));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={lecture ? 'تعديل المحاضرة' : 'إضافة محاضرة جديدة'}
      description="الصق رابط فيديو يوتيوب (Unlisted) أو معرّف الفيديو فقط."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
            إلغاء
          </Button>
          <Button variant="gold" onClick={handleSubmit(onSubmit)} loading={isSubmitting || loadingSecret}>
            {lecture ? 'حفظ التعديلات' : 'إضافة المحاضرة'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field label="عنوان المحاضرة" error={errors.title?.message} required htmlFor="lecture-title">
          <Input id="lecture-title" invalid={Boolean(errors.title)} {...register('title')} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="القسم" error={errors.sectionId?.message} required htmlFor="lecture-section">
            <Select id="lecture-section" invalid={Boolean(errors.sectionId)} {...register('sectionId')}>
              {sections.map((section) => (
                <option key={section.id} value={section.id}>
                  {section.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="مدة المحاضرة (دقيقة)"
            error={errors.durationMinutes?.message}
            required
            htmlFor="lecture-duration"
            hint="اتركها كما هي أو اضغط «جلب من يوتيوب» بعد وضع رابط الفيديو."
          >
            <div className="flex gap-2">
              <Input id="lecture-duration" type="number" min={0} dir="ltr" className="text-start" invalid={Boolean(errors.durationMinutes)} {...register('durationMinutes')} />
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={fetchingDuration}
                onClick={() => void fetchDurationFromYouTube()}
                className="shrink-0"
              >
                جلب من يوتيوب
              </Button>
            </div>
          </Field>
        </div>

        <UnlistedNotice />
        <Field
          label="رابط أو معرّف فيديو يوتيوب"
          error={errors.videoId?.message}
          required
          htmlFor="lecture-video"
          hint="يقبل أي رابط يوتيوب (watch أو youtu.be أو embed أو shorts) أو المعرّف مباشرة — ومسموحاً بالتضمين"
        >
          <Input id="lecture-video" dir="ltr" placeholder="dQw4w9WgXcQ" className="text-start font-mono" invalid={Boolean(errors.videoId)} {...register('videoId')} />
        </Field>

        {previewId && (
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface-2/60 p-3">
            <img src={youtubeThumbnail(previewId)} alt="صورة الفيديو" className="h-16 w-28 rounded-lg object-cover" loading="lazy" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted">معرّف الفيديو</p>
              <p className="font-mono text-sm font-bold" dir="ltr">
                {previewId}
              </p>
              <a
                href={`https://www.youtube.com/watch?v=${previewId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-gold-700 hover:underline dark:text-gold-300"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden />
                فتح على يوتيوب للتحقق
              </a>
            </div>
          </div>
        )}

        <Field label="وصف المحاضرة" error={errors.description?.message} htmlFor="lecture-description">
          <Textarea id="lecture-description" rows={3} invalid={Boolean(errors.description)} {...register('description')} />
        </Field>

        <Switch
          checked={isPreview}
          onChange={(value) => setValue('isPreview', value, { shouldDirty: true })}
          label="معاينة مجانية"
          description="تتيح لغير المشتركين مشاهدة هذه المحاضرة فقط."
        />
      </form>
    </Modal>
  );
}

/* ───────────────────────────── نافذة المرفقات ───────────────────────────── */

function AttachmentsModal({
  courseId,
  lecture,
  onClose,
  onChanged,
}: {
  courseId: string;
  lecture: Lecture;
  onClose: () => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [secret, setSecret] = useState<LectureSecret | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void getLectureSecret(lecture.id)
      .then((value) => {
        if (active) setSecret(value);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [lecture.id]);

  const persist = async (attachments: Attachment[]) => {
    if (!secret) return;
    const input: LectureInput = {
      title: lecture.title,
      description: lecture.description,
      sectionId: lecture.sectionId,
      durationMinutes: lecture.durationMinutes,
      isPreview: lecture.isPreview,
      videoId: secret.videoId,
      attachments,
    };
    await updateLecture(courseId, lecture.id, input);
    setSecret({ ...secret, attachments });
    onChanged();
  };

  const handleAdd = async () => {
    if (!secret || saving) return;
    const trimmedName = name.trim();
    const trimmedUrl = url.trim();
    if (!trimmedName) {
      setFormError('اكتب اسم الملف كما يظهر للطالب.');
      return;
    }
    if (!isFileUrl(trimmedUrl)) {
      setFormError('أدخل رابط ملف صحيح يبدأ بـ https://');
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      const attachment: Attachment = {
        id: generateId(10),
        name: trimmedName,
        url: normalizeFileUrl(trimmedUrl),
        type: detectAttachmentType(trimmedName, trimmedUrl),
      };
      await persist([...secret.attachments, attachment]);
      setName('');
      setUrl('');
      toast.success('تم إضافة المرفق.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر إضافة المرفق.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (attachment: Attachment) => {
    if (!secret || busyId) return;
    setBusyId(attachment.id);
    try {
      await persist(secret.attachments.filter((item) => item.id !== attachment.id));
      toast.success('تم حذف المرفق.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر حذف المرفق.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Modal open onClose={onClose} title={`مرفقات: ${lecture.title}`} description="روابط ملفات PDF أو صور — تظهر للمشتركين فقط." size="md">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="اسم الملف" htmlFor="attachment-name">
          <Input
            id="attachment-name"
            value={name}
            placeholder="ملزمة المحاضرة.pdf"
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="رابط الملف" htmlFor="attachment-url">
          <Input
            id="attachment-url"
            value={url}
            dir="ltr"
            className="text-start"
            placeholder="https://drive.google.com/file/d/.../view"
            onChange={(event) => setUrl(event.target.value)}
          />
        </Field>
      </div>
      {formError && (
        <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400" role="alert">
          {formError}
        </p>
      )}
      <Button
        variant="gold"
        fullWidth
        className="mt-3"
        onClick={() => void handleAdd()}
        disabled={saving || loading}
        icon={saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />}
      >
        {saving ? 'جاري الحفظ...' : 'إضافة رابط مرفق'}
      </Button>
      <p className="mt-2 text-xs text-muted">
        ارفع الملف على Google Drive أو أي خدمة خارجية، ثم الصق رابط المشاركة هنا. لا يوجد رفع ملفات داخل المنصة.
      </p>

      <div className="mt-5">
        {loading ? (
          <LoadingBlock rows={2} />
        ) : !secret || secret.attachments.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">لا توجد مرفقات بعد.</p>
        ) : (
          <ul className="space-y-2">
            {secret.attachments.map((attachment) => (
              <li key={attachment.id} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-2.5">
                <a
                  href={normalizeFileUrl(attachment.url) || attachment.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-w-0 items-center gap-2 text-start"
                >
                  <FileText className="h-4 w-4 shrink-0 text-gold-600 dark:text-gold-300" aria-hidden />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{attachment.name}</span>
                    <span className="block truncate text-xs text-muted" dir="ltr">
                      {attachment.url}
                    </span>
                  </span>
                </a>
                <Button variant="ghost" size="sm" className="text-red-500" disabled={busyId === attachment.id} onClick={() => void handleDelete(attachment)} aria-label="حذف المرفق">
                  {busyId === attachment.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Trash2 className="h-4 w-4" aria-hidden />}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

/* ───────────────────────────── الصفحة ───────────────────────────── */

export default function AdminCourseContentPage() {
  const { courseId = '' } = useParams();
  const toast = useToast();
  const { data: bundle, loading, error, reload, setData } = useAsync<CourseBundle | null>(() => fetchCourseBundle(courseId), [courseId]);

  const [sectionModal, setSectionModal] = useState<{ open: boolean; section: CourseSection | null }>({ open: false, section: null });
  const [lectureModal, setLectureModal] = useState<{ open: boolean; lecture: Lecture | null }>({ open: false, lecture: null });
  const [attachmentsFor, setAttachmentsFor] = useState<Lecture | null>(null);
  const [deletingSection, setDeletingSection] = useState<CourseSection | null>(null);
  const [deletingLecture, setDeletingLecture] = useState<Lecture | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);

  useDocumentMeta({ title: bundle ? `محتوى ${bundle.course.title}` : 'محتوى الكورس', description: 'إدارة الأقسام والمحاضرات.', noIndex: true });

  if (loading && !bundle) return <LoadingBlock rows={4} />;
  if (error) {
    return (
      <div className="space-y-4">
        <Link to="/admin/courses" className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-fg">
          <ArrowRight className="h-4 w-4" aria-hidden />
          العودة للكورسات
        </Link>
        <ErrorState message={error} onRetry={reload} />
      </div>
    );
  }
  if (!bundle) {
    return (
      <div className="space-y-4">
        <Link to="/admin/courses" className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-fg">
          <ArrowRight className="h-4 w-4" aria-hidden />
          العودة للكورسات
        </Link>
        <EmptyState
          icon={<Layers className="h-7 w-7" aria-hidden />}
          title="الكورس غير موجود"
          description="ربما تم حذفه. اختر كورساً آخر من قائمة الكورسات."
          action={
            <ButtonLink to="/admin/courses" variant="gold">
              قائمة الكورسات
            </ButtonLink>
          }
        />
      </div>
    );
  }

  const { course, sections, lectures } = bundle;
  const orderedSections = [...sections].sort((a, b) => a.order - b.order);
  const sectionLectures = (sectionId: string) => lectures.filter((lecture) => lecture.sectionId === sectionId).sort((a, b) => a.order - b.order);

  const commitLectureOrder = async (next: Lecture[]) => {
    const previous = bundle;
    setData({ ...bundle, lectures: next });
    try {
      await reorderLectures(courseId, next.map((lecture) => lecture.id));
    } catch (err) {
      setData(previous);
      toast.error(getErrorMessage(err, 'تعذّر حفظ الترتيب.'));
    }
  };

  const moveLecture = (lecture: Lecture, direction: -1 | 1) => {
    const list = sectionLectures(lecture.sectionId);
    const index = list.findIndex((item) => item.id === lecture.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= list.length) return;
    const next = [...list];
    [next[index], next[target]] = [next[target], next[index]];
    const rebuilt = orderedSections.flatMap((section) => (section.id === lecture.sectionId ? next : sectionLectures(section.id)));
    void commitLectureOrder(rebuilt);
  };

  const dropLecture = (target: Lecture) => {
    if (!dragId || dragId === target.id) return;
    const source = lectures.find((lecture) => lecture.id === dragId);
    if (!source || source.sectionId !== target.sectionId) {
      setDragId(null);
      return;
    }
    const list = sectionLectures(target.sectionId).filter((lecture) => lecture.id !== dragId);
    const index = list.findIndex((lecture) => lecture.id === target.id);
    list.splice(index, 0, source);
    const rebuilt = orderedSections.flatMap((section) => (section.id === target.sectionId ? list : sectionLectures(section.id)));
    setDragId(null);
    void commitLectureOrder(rebuilt);
  };

  const moveSection = async (section: CourseSection, direction: -1 | 1) => {
    const index = orderedSections.findIndex((item) => item.id === section.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= orderedSections.length) return;
    const next = [...orderedSections];
    [next[index], next[target]] = [next[target], next[index]];
    const previous = bundle;
    setData({ ...bundle, sections: next.map((item, position) => ({ ...item, order: position })) });
    try {
      await reorderSections(courseId, next.map((item) => item.id));
      emitStatsRefresh();
    } catch (err) {
      setData(previous);
      toast.error(getErrorMessage(err, 'تعذّر حفظ ترتيب الأقسام.'));
    }
  };

  const handleDeleteSection = async () => {
    if (!deletingSection) return;
    setBusy(true);
    try {
      await deleteSection(courseId, deletingSection.id);
      toast.success('تم حذف القسم ومحاضراته.');
      setDeletingSection(null);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err, 'تعذّر حذف القسم.'));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLecture = async () => {
    if (!deletingLecture) return;
    setBusy(true);
    try {
      await deleteLecture(courseId, deletingLecture.id);
      toast.success('تم حذف المحاضرة.');
      setDeletingLecture(null);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err, 'تعذّر حذف المحاضرة.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/admin/courses" className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-fg">
            <ArrowRight className="h-4 w-4" aria-hidden />
            الكورسات
          </Link>
          <h1 className="mt-2 text-2xl font-black">{course.title}</h1>
          <p className="mt-1 text-sm text-muted">
            {formatSections(orderedSections.length)} • {formatLectures(lectures.length)} — رتّب المحاضرات بالأزرار أو بالسحب والإفلات.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink to={`/courses/${course.id}`} variant="outline" size="sm" icon={<Eye className="h-4 w-4" aria-hidden />}>
            معاينة الكورس
          </ButtonLink>
          <Button
            variant="subtle"
            size="sm"
            onClick={() => setSectionModal({ open: true, section: null })}
            icon={<Plus className="h-4 w-4" aria-hidden />}
          >
            قسم جديد
          </Button>
          <Button
            variant="gold"
            size="sm"
            onClick={() => setLectureModal({ open: true, lecture: null })}
            disabled={orderedSections.length === 0}
            icon={<Plus className="h-4 w-4" aria-hidden />}
          >
            محاضرة جديدة
          </Button>
        </div>
      </div>

      {orderedSections.length === 0 ? (
        <EmptyState
          title="لا توجد أقسام بعد"
          description="أنشئ قسماً أولاً (مثال: الوحدة الأولى)، ثم أضف المحاضرات بداخله."
          action={
            <Button variant="gold" onClick={() => setSectionModal({ open: true, section: null })}>
              إضافة أول قسم
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {orderedSections.map((section, sectionIndex) => {
            const list = sectionLectures(section.id);
            return (
              <Card key={section.id} className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-2/60 px-4 py-3">
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-extrabold">{section.title}</h2>
                    {section.description && <p className="mt-0.5 truncate text-xs text-muted">{section.description}</p>}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="sm" onClick={() => void moveSection(section, -1)} disabled={sectionIndex === 0} aria-label="تحريك القسم لأعلى">
                      <ArrowUp className="h-4 w-4" aria-hidden />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => void moveSection(section, 1)} disabled={sectionIndex === orderedSections.length - 1} aria-label="تحريك القسم لأسفل">
                      <ArrowDown className="h-4 w-4" aria-hidden />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setSectionModal({ open: true, section })} aria-label="تعديل القسم">
                      <Edit3 className="h-4 w-4" aria-hidden />
                    </Button>
                    <Button variant="ghost" size="sm" className="text-red-500" onClick={() => setDeletingSection(section)} aria-label="حذف القسم">
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                </div>

                {list.length === 0 ? (
                  <p className="px-4 py-6 text-center text-sm text-muted">لا توجد محاضرات في هذا القسم.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {list.map((lecture, index) => (
                      <li
                        key={lecture.id}
                        draggable
                        onDragStart={() => setDragId(lecture.id)}
                        onDragEnd={() => setDragId(null)}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={() => dropLecture(lecture)}
                        className={cn('flex flex-col gap-3 px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between', dragId === lecture.id && 'opacity-50')}
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <GripVertical className="mt-1 hidden h-4 w-4 shrink-0 cursor-grab text-muted sm:block" aria-hidden />
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-xs font-bold tabular text-muted">{index + 1}</span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold">{lecture.title}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                              {formatVideoDuration(lecture.durationMinutes) ? (
                                <span>{formatVideoDuration(lecture.durationMinutes)}</span>
                              ) : (
                                <span className="italic text-muted/70">مدة غير معروفة</span>
                              )}
                              {lecture.isPreview && <Badge variant="gold">معاينة مجانية</Badge>}
                              {lecture.hasExam && <Badge variant="info">امتحان</Badge>}
                              {lecture.attachmentsCount > 0 && (
                                <span className="inline-flex items-center gap-1">
                                  <Paperclip className="h-3 w-3" aria-hidden />
                                  {lecture.attachmentsCount}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <Button variant="ghost" size="sm" onClick={() => void moveLecture(lecture, -1)} disabled={index === 0} aria-label="تحريك لأعلى">
                            <ArrowUp className="h-4 w-4" aria-hidden />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => void moveLecture(lecture, 1)} disabled={index === list.length - 1} aria-label="تحريك لأسفل">
                            <ArrowDown className="h-4 w-4" aria-hidden />
                          </Button>
                          <ButtonLink to={`/courses/${course.id}/lectures/${lecture.id}`} variant="ghost" size="sm" aria-label="معاينة المحاضرة">
                            <PlayCircle className="h-4 w-4" aria-hidden />
                          </ButtonLink>
                          <Button variant="ghost" size="sm" onClick={() => setAttachmentsFor(lecture)} aria-label="المرفقات">
                            <Paperclip className="h-4 w-4" aria-hidden />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setLectureModal({ open: true, lecture })} aria-label="تعديل المحاضرة">
                            <Edit3 className="h-4 w-4" aria-hidden />
                          </Button>
                          <Button variant="ghost" size="sm" className="text-red-500" onClick={() => setDeletingLecture(lecture)} aria-label="حذف المحاضرة">
                            <Trash2 className="h-4 w-4" aria-hidden />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Alert variant="info">
        لتغيير فيديو المحاضرة افتح «تعديل» والصق معرّف فيديو يوتيوب الجديد. الفيديوهات تكون Unlisted ولا تظهر إلا للمشتركين.
      </Alert>

      {sectionModal.open && (
        <SectionModal
          open={sectionModal.open}
          courseId={courseId}
          section={sectionModal.section}
          onClose={() => setSectionModal({ open: false, section: null })}
          onSaved={reload}
        />
      )}

      {lectureModal.open && orderedSections.length > 0 && (
        <LectureModal
          open={lectureModal.open}
          courseId={courseId}
          lecture={lectureModal.lecture}
          sections={orderedSections}
          onClose={() => setLectureModal({ open: false, lecture: null })}
          onSaved={reload}
        />
      )}

      {attachmentsFor && (
        <AttachmentsModal
          courseId={courseId}
          lecture={attachmentsFor}
          onClose={() => setAttachmentsFor(null)}
          onChanged={reload}
        />
      )}

      <ConfirmDialog
        open={Boolean(deletingSection)}
        onClose={() => setDeletingSection(null)}
        onConfirm={() => void handleDeleteSection()}
        title="حذف القسم؟"
        description={`سيتم حذف «${deletingSection?.title ?? ''}» وجميع محاضراته وامتحاناتها.`}
        confirmLabel="حذف"
        variant="danger"
        loading={busy}
      />

      <ConfirmDialog
        open={Boolean(deletingLecture)}
        onClose={() => setDeletingLecture(null)}
        onConfirm={() => void handleDeleteLecture()}
        title="حذف المحاضرة؟"
        description={`سيتم حذف «${deletingLecture?.title ?? ''}» ومرفقاتها وامتحانها.`}
        confirmLabel="حذف"
        variant="danger"
        loading={busy}
      />
    </div>
  );
}
