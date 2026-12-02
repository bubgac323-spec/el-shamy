import { useState } from 'react';
import { Check, CreditCard, Eye, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { approvePaymentRequest, getPaymentRequestsPage, rejectPaymentRequest } from '@/services/payments';
import { getFileUrl } from '@/services/files';
import { ADMIN_PAGE_SIZE, GRADE_SHORT_LABEL, PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from '@/lib/constants';
import { rejectReasonSchema } from '@/lib/validation';
import { useCursorPagination } from '@/hooks/useAsync';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { emitStatsRefresh } from '@/lib/events';
import { Alert, Badge, Button, Card, EmptyState, ErrorState, Field, LoadingBlock, Modal, Pagination, Tabs, Textarea } from '@/components/ui';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { getErrorMessage } from '@/lib/errors';
import type { PaymentRequest, PaymentStatus } from '@/types/models';

export default function AdminPaymentsPage() {
  const { profile } = useAuth();
  const toast = useToast();
  const [status, setStatus] = useState<PaymentStatus>('pending');
  const [preview, setPreview] = useState<{ url: string; request: PaymentRequest } | null>(null);
  const [rejecting, setRejecting] = useState<PaymentRequest | null>(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useDocumentMeta({ title: 'طلبات الدفع', description: 'مراجعة طلبات الاشتراك.', noIndex: true });

  const page = useCursorPagination<PaymentRequest>((cursor) => getPaymentRequestsPage(status, cursor, ADMIN_PAGE_SIZE), [status]);

  const openReceipt = async (request: PaymentRequest) => {
    try {
      const url = await getFileUrl(request.receiptPath);
      setPreview({ url, request });
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر فتح صورة الإيصال.'));
    }
  };

  const approve = async (request: PaymentRequest) => {
    if (!profile) return;
    setBusyId(request.id);
    try {
      await approvePaymentRequest(request, profile.uid);
      toast.success(`تم تفعيل ${request.courseTitle} للطالب ${request.userName}.`);
      emitStatsRefresh();
      page.reload();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر قبول الطلب.'));
    } finally {
      setBusyId(null);
    }
  };

  const reject = async () => {
    if (!profile || !rejecting) return;
    const parsed = rejectReasonSchema.safeParse({ reason });
    if (!parsed.success) {
      setReasonError(parsed.error.issues[0]?.message ?? 'اكتب سبب الرفض.');
      return;
    }
    setBusyId(rejecting.id);
    try {
      await rejectPaymentRequest(rejecting, profile.uid, parsed.data.reason);
      toast.success('تم رفض الطلب وإبلاغ الطالب بالسبب.');
      setRejecting(null);
      setReason('');
      setReasonError(null);
      emitStatsRefresh();
      page.reload();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر رفض الطلب.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black">طلبات الدفع</h1>
        <p className="mt-1 text-sm text-muted">راجع الإيصال ثم اقبل الطلب لتفعيل الكورس فوراً، أو ارفضه مع ذكر السبب.</p>
      </div>

      <Tabs
        items={[
          { value: 'pending', label: PAYMENT_STATUS_LABEL.pending },
          { value: 'approved', label: PAYMENT_STATUS_LABEL.approved },
          { value: 'rejected', label: PAYMENT_STATUS_LABEL.rejected },
        ]}
        value={status}
        onChange={(value) => setStatus(value as PaymentStatus)}
      />

      {page.loading && page.items.length === 0 ? (
        <LoadingBlock rows={3} />
      ) : page.error ? (
        <ErrorState message={page.error} onRetry={page.reload} />
      ) : page.items.length === 0 ? (
        <EmptyState
          icon={<CreditCard className="h-7 w-7" aria-hidden />}
          title={status === 'pending' ? 'لا توجد طلبات قيد المراجعة' : 'لا توجد طلبات'}
          description={status === 'pending' ? 'رائع! كل الطلبات تمت مراجعتها.' : undefined}
        />
      ) : (
        <div className="space-y-4">
          {page.items.map((request) => (
            <Card key={request.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-extrabold">{request.userName}</h2>
                    <Badge variant="navy">{GRADE_SHORT_LABEL[request.userGrade]}</Badge>
                    <Badge variant={request.status === 'approved' ? 'success' : request.status === 'rejected' ? 'danger' : 'warning'}>
                      {PAYMENT_STATUS_LABEL[request.status]}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted">
                    {request.courseTitle} • <strong className="tabular text-fg">{formatCurrency(request.amount)}</strong>
                  </p>
                  <dl className="mt-3 grid gap-x-6 gap-y-1 text-xs text-muted sm:grid-cols-2">
                    <div>
                      <dt className="inline">رقم الطالب: </dt>
                      <dd className="inline font-mono" dir="ltr">
                        {request.userPhone}
                      </dd>
                    </div>
                    <div>
                      <dt className="inline">طريقة التحويل: </dt>
                      <dd className="inline font-semibold text-fg">{PAYMENT_METHOD_LABEL[request.method]}</dd>
                    </div>
                    <div>
                      <dt className="inline">المحوَّل منه: </dt>
                      <dd className="inline font-mono" dir="ltr">
                        {request.senderNumber}
                      </dd>
                    </div>
                    <div>
                      <dt className="inline">رقم العملية: </dt>
                      <dd className="inline font-mono font-bold text-fg" dir="ltr">
                        {request.transactionRef}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-2 text-xs text-muted">{formatDateTime(request.createdAt)}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="subtle" size="sm" onClick={() => void openReceipt(request)} icon={<Eye className="h-4 w-4" aria-hidden />}>
                    الإيصال
                  </Button>
                  {request.status === 'pending' && (
                    <>
                      <Button variant="gold" size="sm" loading={busyId === request.id} onClick={() => void approve(request)} icon={<Check className="h-4 w-4" aria-hidden />}>
                        قبول وتفعيل
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-red-600"
                        disabled={busyId === request.id}
                        onClick={() => {
                          setRejecting(request);
                          setReason('');
                          setReasonError(null);
                        }}
                        icon={<X className="h-4 w-4" aria-hidden />}
                      >
                        رفض
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {request.status === 'rejected' && request.rejectionReason && (
                <Alert variant="error" className="mt-4 p-3" title="سبب الرفض">
                  {request.rejectionReason}
                </Alert>
              )}
            </Card>
          ))}
          <Pagination pageNumber={page.pageNumber} hasPrev={page.hasPrev} hasNext={page.hasNext} onPrev={page.prev} onNext={page.next} loading={page.loading} />
        </div>
      )}

      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title="إيصال التحويل"
        description={preview ? `${preview.request.userName} — ${formatCurrency(preview.request.amount)} — رقم العملية ${preview.request.transactionRef}` : undefined}
        size="lg"
      >
        {preview && <img src={preview.url} alt="إيصال التحويل" className="mx-auto max-h-[70vh] w-auto rounded-2xl border border-line object-contain" />}
        {preview && preview.request.status === 'pending' && (
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button
              variant="gold"
              loading={busyId === preview.request.id}
              onClick={() => {
                const target = preview.request;
                setPreview(null);
                void approve(target);
              }}
              icon={<Check className="h-4 w-4" aria-hidden />}
            >
              قبول وتفعيل
            </Button>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        title="رفض طلب الدفع"
        description="اكتب سبب الرفض ليظهر للطالب بوضوح."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRejecting(null)} disabled={Boolean(busyId)}>
              إلغاء
            </Button>
            <Button variant="danger" onClick={() => void reject()} loading={busyId === rejecting?.id}>
              تأكيد الرفض
            </Button>
          </>
        }
      >
        <Field label="سبب الرفض" error={reasonError ?? undefined} required htmlFor="reject-reason">
          <Textarea
            id="reject-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="مثال: رقم العملية غير صحيح أو الإيصال غير واضح."
            invalid={Boolean(reasonError)}
          />
        </Field>
      </Modal>
    </div>
  );
}
