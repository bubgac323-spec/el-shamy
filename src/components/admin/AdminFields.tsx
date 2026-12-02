import { useRef, useState } from 'react';
import { ImagePlus, Loader2, Plus, Trash2 } from 'lucide-react';
import { uploadPublicImage } from '@/services/files';
import { useToast } from '@/contexts/ToastContext';
import { getErrorMessage } from '@/lib/errors';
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

/** رفع صورة مع معاينة — يرجع رابط الصورة */
export function ImageField({
  label,
  value,
  onChange,
  folder,
  error,
  hint,
  aspect = 'aspect-[16/9]',
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  folder: 'courses' | 'site';
  error?: string;
  hint?: string;
  aspect?: string;
}) {
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('يُرجى اختيار ملف صورة.');
      return;
    }
    setUploading(true);
    try {
      const url = await uploadPublicImage(file, folder);
      onChange(url);
      toast.success('تم رفع الصورة.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر رفع الصورة.'));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <Field label={label} error={error} hint={hint}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {value ? (
          <img src={value} alt={label} className={`${aspect} w-full max-w-[220px] rounded-xl border border-line object-cover`} loading="lazy" />
        ) : (
          <div className={`${aspect} grid w-full max-w-[220px] place-items-center rounded-xl border-2 border-dashed border-line text-muted`}>
            <ImagePlus className="h-6 w-6" aria-hidden />
          </div>
        )}
        <div className="flex flex-col gap-2">
          <input ref={inputRef} type="file" accept="image/*" className="sr-only" onChange={(event) => void handleFile(event.target.files?.[0])} />
          <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()} disabled={uploading} icon={uploading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ImagePlus className="h-4 w-4" aria-hidden />}>
            {uploading ? 'جاري الرفع...' : value ? 'تغيير الصورة' : 'رفع صورة'}
          </Button>
          {value && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange('')} className="text-red-500">
              إزالة
            </Button>
          )}
        </div>
      </div>
    </Field>
  );
}
