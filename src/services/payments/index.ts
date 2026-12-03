import { backend } from '@/lib/backend';
import { where, type DocData, type Unsubscribe } from '@/lib/db/types';
import { byNewest, paginate } from '@/lib/db/clientQuery';
import { formatDate, generateId } from '@/lib/utils';
import { MAX_PENDING_PAYMENT_REQUESTS } from '@/lib/constants';
import { manualTransferProvider } from './manualProvider';
import { buildSubscription } from '../subscriptions';
import type { AppUser, Course, Page, PaymentRequest, PaymentStatus, Subscription } from '@/types/models';
import type { CreatePaymentInput, PaymentProvider, PaymentSubmission } from './types';

const { db } = backend;

const byNewestRequest = byNewest<PaymentRequest>('createdAt');

class PaymentService {
  private readonly providers = new Map<string, PaymentProvider>();
  private activeId = '';

  register(provider: PaymentProvider): void {
    this.providers.set(provider.id, provider);
    if (!this.activeId) this.activeId = provider.id;
  }

  setActive(id: string): void {
    if (!this.providers.has(id)) throw new Error(`مزوّد الدفع غير مسجّل: ${id}`);
    this.activeId = id;
  }

  get active(): PaymentProvider {
    const provider = this.providers.get(this.activeId);
    if (!provider) throw new Error('لا يوجد مزوّد دفع مفعّل.');
    return provider;
  }
}

export const paymentService = new PaymentService();
paymentService.register(manualTransferProvider);
paymentService.setActive(manualTransferProvider.id);

export async function submitPayment(input: CreatePaymentInput): Promise<PaymentSubmission> {
  // حد أقصى للطلبات المفتوحة: يمنع إغراق لوحة المراجعة وتكرار الصور في مستندات كثيرة
  const pending = await countPendingRequests(input.user.uid);
  if (pending >= MAX_PENDING_PAYMENT_REQUESTS) {
    throw new Error(
      `لديك ${pending} طلبات دفع قيد المراجعة. انتظر رد الإدارة أو ألغِ طلباً من صفحة «طلبات الدفع» قبل إرسال طلب جديد.`,
    );
  }
  return paymentService.active.submit(input);
}

/** عدد طلبات الدفع قيد المراجعة للطالب (استعلام واحد على uid ثم عدّ في المتصفح) */
export async function countPendingRequests(uid: string): Promise<number> {
  const snap = await db.getDocs<PaymentRequest>(db.query(db.collection('paymentRequests'), where('uid', '==', uid)));
  return snap.docs.filter((doc) => (doc.data() as PaymentRequest).status === 'pending').length;
}

/**
 * طلبات دفع الطالب — مستمع لحظي على طلبات الطالب نفسه فقط (مسموح).
 * استعلام واحد فقط (uid)؛ الترتيب في المتصفح.
 */
export function subscribeMyPaymentRequests(
  uid: string,
  next: (requests: PaymentRequest[]) => void,
  error?: (error: Error) => void,
): Unsubscribe {
  return db.onSnapshot<PaymentRequest>(
    db.query(db.collection('paymentRequests'), where('uid', '==', uid)),
    (snap) => {
      const docs = 'docs' in snap ? snap.docs : [];
      next(docs.map((doc) => doc.data() as PaymentRequest).sort(byNewestRequest).slice(0, 50));
    },
    error,
  );
}

export async function getMyPaymentRequests(uid: string): Promise<PaymentRequest[]> {
  const snap = await db.getDocs<PaymentRequest>(db.query(db.collection('paymentRequests'), where('uid', '==', uid)));
  return snap.docs.map((doc) => doc.data() as PaymentRequest).sort(byNewestRequest).slice(0, 50);
}

export async function hasPendingRequest(uid: string, courseId: string): Promise<boolean> {
  const snap = await db.getDocs<PaymentRequest>(db.query(db.collection('paymentRequests'), where('uid', '==', uid)));
  return snap.docs.some((doc) => {
    const request = doc.data() as PaymentRequest;
    return request.courseId === courseId && request.status === 'pending';
  });
}

export async function getPaymentRequest(id: string): Promise<PaymentRequest | null> {
  const snap = await db.getDoc<PaymentRequest>(db.doc(`paymentRequests/${id}`));
  return snap.data() ?? null;
}

/**
 * قائمة طلبات الدفع للأدمن — ترقيم صفحات.
 * استعلام واحد فقط (status)؛ الترتيب والترقيم في المتصفح.
 */
export async function getPaymentRequestsPage(
  status: PaymentStatus,
  cursor: unknown[] | null,
  pageSize: number,
): Promise<Page<PaymentRequest>> {
  const snap = await db.getDocs<PaymentRequest>(db.query(db.collection('paymentRequests'), where('status', '==', status)));
  return paginate(snap.docs.map((doc) => doc.data() as PaymentRequest).sort(byNewestRequest), cursor, pageSize);
}

/** موافقة الأدمن: تحديث الطلب + تفعيل الاشتراك فوراً + إشعار للطالب — في معاملة واحدة */
export async function approvePaymentRequest(request: PaymentRequest, adminUid: string): Promise<void> {
  const courseRef = db.doc(`courses/${request.courseId}`);
  const userRef = db.doc(`users/${request.uid}`);
  const subscriptionRef = db.doc(`subscriptions/${request.uid}_${request.courseId}`);
  const requestRef = db.doc(`paymentRequests/${request.id}`);

  await db.runTransaction(async (tx) => {
    const [courseSnap, userSnap, subscriptionSnap, requestSnap] = await Promise.all([
      tx.get<Course>(courseRef),
      tx.get<AppUser>(userRef),
      tx.get<Subscription>(subscriptionRef),
      tx.get<PaymentRequest>(requestRef),
    ]);
    const course = courseSnap.data();
    const user = userSnap.data();
    if (!course) throw new Error('الكورس المرتبط بالطلب غير موجود.');
    if (!user) throw new Error('حساب الطالب غير موجود.');
    if (!requestSnap.exists || requestSnap.data()?.status !== 'pending') {
      throw new Error('تمت مراجعة هذا الطلب بالفعل.');
    }

    const subscription = buildSubscription({
      existing: subscriptionSnap.data() ?? null,
      user,
      course,
      source: 'payment',
      paymentRequestId: request.id,
      now: new Date(),
    });

    tx.update(requestRef, {
      status: 'approved',
      rejectionReason: null,
      reviewedAt: db.serverTimestamp(),
      reviewedBy: adminUid,
    });
    tx.set(subscriptionRef, subscription as unknown as DocData, { merge: true });
    tx.set(db.doc(`notifications/${request.uid}/items/${generateId()}`), {
      type: 'payment',
      title: 'تم قبول طلب الدفع',
      body: `تم تفعيل ${course.title} حتى ${formatDate(subscription.endAt)}.`,
      link: `/courses/${course.id}`,
      read: false,
      createdAt: db.serverTimestamp(),
    });
  });
}

export async function rejectPaymentRequest(request: PaymentRequest, adminUid: string, reason: string): Promise<void> {
  const cleanReason = reason.trim();
  if (!cleanReason) throw new Error('اكتب سبب الرفض ليظهر للطالب.');
  const batch = db.batch();
  batch.update(db.doc(`paymentRequests/${request.id}`), {
    status: 'rejected',
    rejectionReason: cleanReason,
    reviewedAt: db.serverTimestamp(),
    reviewedBy: adminUid,
  });
  batch.set(db.doc(`notifications/${request.uid}/items/${generateId()}`), {
    type: 'payment',
    title: 'تم رفض طلب الدفع',
    body: `${request.courseTitle}: ${cleanReason}`,
    link: '/dashboard/payments',
    read: false,
    createdAt: db.serverTimestamp(),
  });
  await batch.commit();
}

/** إلغاء طلب قيد المراجعة من قِبل الطالب */
export async function cancelPaymentRequest(request: PaymentRequest): Promise<void> {
  if (request.status !== 'pending') throw new Error('لا يمكن إلغاء طلب تمت مراجعته.');
  await db.deleteDoc(db.doc(`paymentRequests/${request.id}`));
}
