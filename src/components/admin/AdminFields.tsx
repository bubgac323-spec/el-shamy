import { ImagePlus, Plus, Trash2 } from 'lucide-react';
import { normalizeImageUrl } from '@/services/files';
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

/**
 * صورة عبر رابط URL — لا يوجد رفع ملفات (بدون Firebase Storage).
 * يقبل رابطاً مباشراً (https) أو صورة داخل الموقع (/images/...) أو رابط مشاركة Google Drive.
 */
export function ImageField({
  label,
  value,
  onChange,
  error,
  hint,
  aspect = 'aspect-[16/9]',
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  error?: string;
  hint?: string;
  aspect?: string;
}) {
  const preview = normalizeImageUrl(value);

  return (
    <Field label={label} error={error} hint={hint ?? 'ضع رابط الصورة المباشر (https://) أو رابط Google Drive'}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {preview ? (
          <img src={preview} alt={label} className={`${aspect} w-full max-w-[220px] rounded-xl border border-line object-cover`} loading="lazy" />
        ) : (
          <div className={`${aspect} grid w-full max-w-[220px] place-items-center rounded-xl border-2 border-dashed border-line text-muted`}>
            <ImagePlus className="h-6 w-6" aria-hidden />
          </div>
        )}
        <div className="flex w-full flex-col gap-2">
          <Input
            value={value}
            dir="ltr"
            className="text-start"
            placeholder="https://example.com/image.jpg"
            onChange={(event) => onChange(event.target.value)}
            aria-label={label}
          />
          {value && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange('')} className="self-start text-red-500">
              إزالة
            </Button>
          )}
        </div>
      </div>
    </Field>
  );
}
