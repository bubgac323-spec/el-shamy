import { useState } from 'react';
import { AlertTriangle, ImageOff } from 'lucide-react';
import { Alert, Modal } from '@/components/ui';
import { isReceiptDataUrl } from '@/lib/utils';

/**
 * عرض إيصال التحويل — صورة فقط، بأمان:
 *  - يُقبل `data:image/(jpeg|png|webp);base64,…` فقط داخل <img>
 *  - أي قيمة أخرى (رابط خارجي، نص، صيغة أخرى) تُعرض كنص عادي بلا رابط قابل للضغط
 *  - تحذير واضح بعدم فتح روابط غير معروفة مرفق دائماً
 */
export function ReceiptPreviewModal({
  open,
  onClose,
  receiptUrl,
  title = 'إيصال التحويل',
  description,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  receiptUrl: string | null | undefined;
  title?: string;
  description?: string;
  footer?: React.ReactNode;
}) {
  const [broken, setBroken] = useState(false);
  const value = (receiptUrl ?? '').trim();
  const safe = isReceiptDataUrl(value);

  return (
    <Modal
      open={open}
      onClose={() => {
        setBroken(false);
        onClose();
      }}
      title={title}
      description={description}
      size="lg"
      footer={footer}
    >
      <Alert variant="warning" title="لا تفتح روابط غير معروفة" className="mb-4">
        الإيصال يُعرض هنا كصورة فقط. لا تفتح أي رابط يرسله الطالب خارج المنصة، ولا تدخل بياناتك في صفحة وصلت من رسالة.
      </Alert>

      {safe && !broken ? (
        <img
          src={value}
          alt="إيصال التحويل"
          onError={() => setBroken(true)}
          className="mx-auto max-h-[70vh] w-auto rounded-2xl border border-line object-contain"
        />
      ) : (
        <div className="rounded-2xl border border-dashed border-line bg-surface-2/50 p-5 text-center">
          <ImageOff className="mx-auto mb-2 h-7 w-7 text-muted" aria-hidden />
          <p className="text-sm font-bold text-fg">{broken ? 'تعذّر عرض صورة الإيصال' : 'الإيصال ليس صورة صالحة للعرض'}</p>
          <p className="mt-1 text-xs text-muted">يفضّل رفض الطلب وطلب إيصال جديد بصيغة JPG أو PNG أو WEBP من الطالب.</p>
          {value && (
            <div className="mt-4 text-start">
              <p className="mb-1 flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                قيمة الإيصال كما وصلت (نص فقط — غير قابل للفتح)
              </p>
              <p dir="ltr" className="max-h-40 overflow-auto break-all rounded-xl border border-line bg-surface p-3 font-mono text-xs text-muted">
                {value.slice(0, 600)}
                {value.length > 600 ? '…' : ''}
              </p>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
