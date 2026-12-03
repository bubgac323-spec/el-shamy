import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { EyeOff, ImagePlus, Loader2, Plus, Trash2 } from 'lucide-react';
import { normalizeImageUrl, prepareImage } from '@/services/files';
import { getErrorMessage } from '@/lib/errors';
import { cn, formatFileSize, isImageDataUrl } from '@/lib/utils';
import { Button, Field, Input } from '@/components/ui';

/** قائمة نصوص قابلة للإضافة والحذف (مميزات الكورس، نبذة المستر…) */
export function StringListField({
  label,
  values,
  onChange,
  error,
  placeholder = 'اكتب بنداً جديداً',
  addLabel = 'إضافة بند',
}: {
  label: string;
  values: string[];
  onChange: (next: string[]) => void;
  error?: string;
  placeholder?: string;
  addLabel?: string;
}) {
  return (
    <div className="w-full">
      <span className="label-base">{label}</span>
      <div className="space-y-2">
        {values.map((value, index) => (
          <div key={index} className="flex items-center gap-2">
            <Input
              value={value}
              placeholder={placeholder}
              onChange={(event) => {
                const next = [...values];
                next[index] = event.target.value;
                onChange(next);
              }}
              aria-label={`${label} ${index + 1}`}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onChange(values.filter((_, itemIndex) => itemIndex !== index))}
              aria-label="حذف البند"
              className="shrink-0 text-red-500"
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        ))}
      </div>
      <Button type="button" variant="subtle" size="sm" className="mt-2" onClick={() => onChange([...values, ''])} icon={<Plus className="h-4 w-4" aria-hidden />}>
        {addLabel}
      </Button>
      {error && (
        <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

const DEFAULT_HINT = 'JPG أو PNG أو WEBP — يتم تصغير الصورة تلقائياً إلى عرض 800 بكسل وحفظها داخل قاعدة البيانات.';

/**
 * تنبيه ثابت قبل حقول روابط يوتيوب في لوحة الأدمن.
 * الفيديوهات الخاصة (Private) لا تعمل داخل المنصة، والروابط المباشرة القابلة للبحث تكشف المحتوى للمشتركين ولغيرهم.
 */
export function UnlistedNotice({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100', className)}>
      <EyeOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <p>
        <strong className="font-extrabold">الفيديوهات تتحط Unlisted (غير مدرج) على يوتيوب:</strong> فيديو Private لن يعمل داخل المنصة،
        وفيديو Public يجعل المحاضرة متاحة لأي شخص على يوتيوب. Unlisted يظهر فقط لمن يملك الرابط، فاحتفظ به داخل المنصة ولا تنشره.
      </p>
    </div>
  );
}

/**
 * رفع صورة من الجهاز — لا يوجد Firebase Storage.
 * الصورة تُصغَّر داخل المتصفح (canvas) وتُحفظ كـ base64 في Firestore، مع معاينة فورية وزرَّي تغيير وحذف.
 * يقبل السحب والإفلات، ويرفض أي ملف ليس صورة (JPG / PNG / WEBP).
 */
export function ImageField({
  label,
  value,
  onChange,
  error,
  hint,
  aspect = 'aspect-[16/9]',
  prepare = prepareImage,
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  error?: string;
  hint?: string;
  aspect?: string;
  /** دالة تجهيز الصورة — الافتراضي صور الكورسات/المستر، وصور الأسئلة لها ميزانية أصغر */
  prepare?: (file: File) => Promise<string>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const preview = normalizeImageUrl(value);
  const message = localError ?? error;
  // حجم الصورة الفعلي ≈ طول الحمولة بعد الفاصلة × 3/4 (بدون احتساب بادئة data URL)
  const trimmedValue = value.trim();
  const sizeLabel = isImageDataUrl(trimmedValue)
    ? formatFileSize(Math.round(((trimmedValue.length - trimmedValue.indexOf(',') - 1) * 3) / 4))
    : null;

  const openPicker = () => inputRef.current?.click();

  const handleFile = async (file: File | null | undefined) => {
    if (!file) return;
    setBusy(true);
    setLocalError(null);
    try {
      onChange(await prepare(file));
    } catch (cause) {
      setLocalError(getErrorMessage(cause, 'تعذّر تجهيز الصورة. جرّب صورة أخرى.'));
    } finally {
      setBusy(false);
      // إعادة ضبط الحقل حتى يمكن اختيار نفس الملف مرة أخرى
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!dragging) setDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    void handleFile(event.dataTransfer.files?.[0]);
  };

  return (
    <Field label={label} error={message} hint={hint ?? DEFAULT_HINT}>
      <div
        onDragEnter={handleDragOver}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn('rounded-2xl border-2 border-dashed transition-colors', dragging ? 'border-accent bg-accent/10' : 'border-line bg-surface-2/40')}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label={label}
          onChange={(event: ChangeEvent<HTMLInputElement>) => void handleFile(event.target.files?.[0])}
        />

        {preview ? (
          <div className="flex flex-col items-center gap-3 p-3 sm:flex-row sm:items-center">
            <div className={cn('relative w-full max-w-[260px] shrink-0 overflow-hidden rounded-xl border border-line bg-surface', aspect)}>
              <img src={preview} alt={label} className="h-full w-full object-cover" />
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto">
              <Button type="button" variant="subtle" size="sm" onClick={openPicker} loading={busy} icon={<ImagePlus className="h-4 w-4" aria-hidden />}>
                تغيير الصورة
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setLocalError(null);
                  onChange('');
                }}
                className="text-red-500"
                icon={<Trash2 className="h-4 w-4" aria-hidden />}
              >
                حذف الصورة
              </Button>
              {sizeLabel && <p className="text-xs text-muted">الحجم بعد التصغير: {sizeLabel}</p>}
              <p className="text-xs text-muted">أو اسحب صورة جديدة وسيبها هنا للتبديل</p>
            </div>
          </div>
        ) : (
          <button type="button" onClick={openPicker} disabled={busy} className="flex w-full flex-col items-center gap-2 px-4 py-8 text-center">
            {busy ? <Loader2 className="h-9 w-9 animate-spin text-accent" aria-hidden /> : <ImagePlus className="h-9 w-9 text-muted" aria-hidden />}
            <span className="text-sm font-bold text-fg">{busy ? 'جاري تجهيز الصورة…' : 'اختار صورة من الجهاز أو اسحبها وسيبها هنا'}</span>
            <span className="text-xs text-muted">JPG أو PNG أو WEBP — يتم تصغير الصورة تلقائياً قبل الحفظ</span>
          </button>
        )}
      </div>
    </Field>
  );
}
