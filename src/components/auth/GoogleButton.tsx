import { useState } from 'react';
import { Alert, Button } from '@/components/ui';
import { loginWithGoogle } from '@/services/auth';
import { getAuthErrorMessage } from '@/lib/auth/types';
import { getErrorMessage } from '@/lib/errors';
import { detectInAppBrowser, WEBVIEW_GOOGLE_MESSAGE } from '@/lib/webview';
import { consumeDeviceConsent } from '@/lib/deviceConsent';

/** شعار جوجل الرسمي (SVG مضمّن — بدون طلبات شبكة) */
function GoogleGlyph() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.9l-7.97 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/**
 * زر «المتابعة بحساب جوجل» — يستخدمه تسجيل الدخول والتسجيل.
 *  - في WebView (واتساب/إنستجرام) بيعرض رسالة «افتح الصفحة في Chrome أو Safari» بدون أي محاولة.
 *  - أول دخول بيربط الجهاز تلقائياً (نفس سياسة البريد وكلمة المرور).
 */
export function GoogleButton({
  label = 'المتابعة بحساب جوجل',
  disabled = false,
  onBeforeSignIn,
  onSuccess,
}: {
  label?: string;
  disabled?: boolean;
  /** يُستدعى قبل أي محاولة دخول — لتأكيد موافقة الجهاز في صفحة التسجيل */
  onBeforeSignIn?: () => Promise<boolean> | boolean;
  onSuccess: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inApp = detectInAppBrowser();

  const handleClick = async () => {
    setError(null);
    if (inApp) {
      setError(WEBVIEW_GOOGLE_MESSAGE);
      return;
    }
    if (onBeforeSignIn && !(await onBeforeSignIn())) return;
    setBusy(true);
    try {
      const result = await loginWithGoogle();
      if (result.kind === 'unsupported') {
        setError(WEBVIEW_GOOGLE_MESSAGE);
        return;
      }
      if (result.kind === 'redirect') return; // الصفحة هتغيّر — الـ AuthContext هيكمّل
      consumeDeviceConsent();
      onSuccess();
    } catch (err) {
      const code = (err as { code?: string }).code;
      setError(code ? getAuthErrorMessage(code) : getErrorMessage(err, 'تعذّر الدخول بجوجل. جرّب تاني.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="outline"
        fullWidth
        size="lg"
        loading={busy}
        disabled={disabled || busy}
        onClick={() => void handleClick()}
        icon={<GoogleGlyph />}
        className="justify-center font-extrabold"
      >
        {label}
      </Button>
      {inApp && !error && (
        <Alert variant="warning" title="افتح في متصفح عادي">
          إنت فاتح الصفحة جوه تطبيق. الدخول بجوجل مش بيشتغل هنا — افتح الصفحة في Chrome أو Safari، أو سجّل بالبريد وكلمة المرور من هنا عادي.
        </Alert>
      )}
      {error && <Alert variant="error">{error}</Alert>}
    </div>
  );
}
