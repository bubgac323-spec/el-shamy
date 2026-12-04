import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Ticket } from 'lucide-react';
import { ActivationCodeError, CODE_ERRORS, normalizeCode, redeemCode } from '@/services/codes';
import { invalidateCourseBundle } from '@/services/courses';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { Alert, Button, Card, Input } from '@/components/ui';
import { formatDate } from '@/lib/utils';
import { ACTIVATION_CODE_LENGTH } from '@/lib/constants';
import type { RedeemResult } from '@/services/codes';

/**
 * كارت «عندك كود تفعيل؟» في لوحة الطالب.
 * هو المكان الوحيد لتفعيل الأكواد عند الطالب — لا يوجد أي مسار آخر.
 */
export function RedeemCodeCard({ onRedeemed }: { onRedeemed?: () => void }) {
  const { profile } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<RedeemResult | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // ?code=ABCD-EFGH-JKLM من كوبون QR: نملأ الخانة ونركّز عليها فقط — بدون إرسال تلقائي
  useEffect(() => {
    const fromUrl = params.get('code');
    if (!fromUrl) return;
    setValue(fromUrl.toUpperCase().slice(0, 14));
    inputRef.current?.focus();
    // نشيل المعامل من الرابط مع الحفاظ على المسار وباقي المعاملات
    const next = new URLSearchParams(params);
    next.delete('code');
    setParams(next, { replace: true });
  }, [params, setParams]);

  if (profile?.role === 'admin') return null;

  const submit = async () => {
    if (!profile) return;
    const clean = normalizeCode(value);
    setError(null);
    setSuccess(null);

    if (clean.length !== ACTIVATION_CODE_LENGTH) {
      setError(CODE_ERRORS.length);
      return;
    }

    setBusy(true);
    try {
      const result = await redeemCode(
        { uid: profile.uid, name: profile.name, phone: profile.phone },
        clean,
      );
      setSuccess(result);
      setValue('');
      // الكاش يحتفظ بالباندل 10 دقائق — نبطله حتى تظهر بطاقة الكورس في «كورساتي» فوراً
      invalidateCourseBundle(result.courseId);
      toast.success(result.extended ? 'تم تمديد اشتراكك بنجاح.' : 'تم فتح الكورس بنجاح.');
      onRedeemed?.();
    } catch (err) {
      setError(err instanceof ActivationCodeError ? err.message : CODE_ERRORS.failed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-5">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gold-500/15 text-gold-700 dark:text-gold-300">
          <Ticket className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-extrabold">عندك كود تفعيل؟</h2>
          <p className="mt-0.5 text-xs text-muted">اكتب الكود اللي في الكوبون عشان تفتح الكورس بتاعك على طول.</p>

          <form
            className="mt-3 flex flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <Input
              ref={inputRef}
              value={value}
              onChange={(event) => setValue(event.target.value.toUpperCase())}
              dir="ltr"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              maxLength={14}
              placeholder="RAMY-12345678"
              className="font-mono text-base tracking-widest sm:flex-1"
              aria-label="كود التفعيل"
              invalid={Boolean(error)}
            />
            <Button type="submit" loading={busy} disabled={normalizeCode(value).length !== ACTIVATION_CODE_LENGTH}>
              فعّل الكود
            </Button>
          </form>

          {error && (
            <div className="mt-3">
              <Alert variant="error">{error}</Alert>
            </div>
          )}

          {success && (
            <div className="mt-3">
              <Alert variant="success" title="تم تفعيل الكود">
                <span className="font-bold">{success.courseTitle}</span> —{' '}
                {success.extended ? 'اشتراكك اتجدّد لحد' : 'الكورس اتفتح لحد'} {formatDate(success.endAt)}.
              </Alert>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

export default RedeemCodeCard;
