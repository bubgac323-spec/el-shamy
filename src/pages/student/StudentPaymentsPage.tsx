import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CreditCard, Eye, Receipt, Trash2, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { cancelPaymentRequest, subscribeMyPaymentRequests } from '@/services/payments';
import { getFileUrl } from '@/services/files';
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from '@/lib/constants';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { Alert, Badge, Button, ButtonLink, Card, ConfirmDialog, EmptyState, Modal } from '@/components/ui';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { getErrorMessage } from '@/lib/errors';
import type { PaymentRequest } from '@/types/models';

export default function StudentPaymentsPage() {
  const { profile } = useAuth();
  const toast = useToast();
  const [requests, setRequests] = useState<PaymentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<{ url: string; request: PaymentRequest } | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PaymentRequest | null>(null);
  const [busy, setBusy] = useState(false);

  useDocumentMeta({ title: 'طلبات الدفع', description: 'متابعة حالة طلبات الاشتراك.', noIndex: true });

  const uid = profile?.uid;
  useEffect(() => {
    if (!uid) return;
    setLoading(true);
    return subscribeMyPaymentRequests(
      uid,
      (items) => {
        setRequests(items);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        toast.error(getErrorMessage(error, 'تعذّر تحميل طلبات الدفع.'));
      },
    );
  }, [uid, toast]);

  const openReceipt = async (request: PaymentRequest) => {
    try {
      const url = await getFileUrl(request.receiptPath);
      setPreview({ url, request });
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر فتح صورة الإيصال.'));
    }
  };

  const handleCancel = async () => {
    if (!cancelTarget) return;
    setBusy(true);
    try {
      await cancelPaymentRequest(cancelTarget);
      toast.success('تم إلغاء الطلب.');
      setCancelTarget(null);
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر إلغاء الطلب.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-app max-w-4xl py-8 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black sm:text-2xl">طلبات الدفع</h1>
          <p className="mt-1 text-sm text-muted">تابع حالة طلبات الاشتراك التي أرسلتها.</p>
        </div>
        <ButtonLink to="/courses" variant="outline" icon={<CreditCard className="h-4 w-4" aria-hidden />}>
          اشتراك جديد
        </ButtonLink>
      </div>

      <div className="mt-6 space-y-4">
        {loading ? (
          <Card className="p-8 text-center text-sm text-muted">جاري تحميل الطلبات...</Card>
        ) : requests.length === 0 ? (
          <EmptyState
            icon={<Receipt className="h-7 w-7" aria-hidden />}
            title="لا توجد طلبات دفع"
            description="عند الاشتراك في كورس سيظهر طلبك هنا مع حالته."
            action={
              <ButtonLink to="/courses" variant="gold">
                تصفّح الكورسات
              </ButtonLink>
            }
          />
        ) : (
          requests.map((request) => (
            <Card key={request.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold">{request.courseTitle}</h2>
                  <p className="mt-1 text-xs text-muted">
                    {PAYMENT_METHOD_LABEL[request.method]} • {formatCurrency(request.amount)} • {formatDateTime(request.createdAt)}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    رقم العملية: <span className="font-mono" dir="ltr">{request.transactionRef}</span>
                  </p>
                </div>
                <Badge variant={request.status === 'approved' ? 'success' : request.status === 'rejected' ? 'danger' : 'warning'}>
                  {PAYMENT_STATUS_LABEL[request.status]}
                </Badge>
              </div>

              {request.status === 'rejected' && request.rejectionReason && (
                <Alert variant="error" className="mt-4 p-3" title="سبب الرفض">
                  {request.rejectionReason}
                </Alert>
              )}
              {request.status === 'approved' && (
                <Alert variant="success" className="mt-4 p-3">
                  تم تفعيل الكورس. <Link to={`/courses/${request.courseId}`} className="font-bold underline">ابدأ المشاهدة الآن</Link>
                </Alert>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                <Button variant="subtle" size="sm" onClick={() => void openReceipt(request)} icon={<Eye className="h-4 w-4" aria-hidden />}>
                  عرض الإيصال
                </Button>
                {request.status === 'pending' && (
                  <Button variant="ghost" size="sm" onClick={() => setCancelTarget(request)} icon={<Trash2 className="h-4 w-4 text-red-500" aria-hidden />} className="text-red-600">
                    إلغاء الطلب
                  </Button>
                )}
                {request.status === 'rejected' && (
                  <ButtonLink to={`/checkout/${request.courseId}`} variant="gold" size="sm">
                    إرسال طلب جديد
                  </ButtonLink>
                )}
              </div>
            </Card>
          ))
        )}
      </div>

      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title="إيصال التحويل"
        description={preview ? `${preview.request.courseTitle} — ${formatCurrency(preview.request.amount)}` : undefined}
        size="lg"
      >
        {preview && <img src={preview.url} alt="إيصال التحويل" className="mx-auto max-h-[70vh] w-auto rounded-2xl border border-line object-contain" />}
        <div className="mt-4 flex justify-end">
          <Button variant="ghost" onClick={() => setPreview(null)} icon={<X className="h-4 w-4" aria-hidden />}>
            إغلاق
          </Button>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => void handleCancel()}
        title="إلغاء طلب الدفع؟"
        description="سيتم حذف الطلب وصورة الإيصال. يمكنك إرسال طلب جديد في أي وقت."
        confirmLabel="نعم، إلغاء الطلب"
        variant="danger"
        loading={busy}
      />
    </div>
  );
}
