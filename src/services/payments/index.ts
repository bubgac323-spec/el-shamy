import { backend } from '@/lib/backend';
import { limit, orderBy, startAfter, where, type DocData, type QueryConstraint, type Unsubscribe } from '@/lib/db/types';
import { formatDate, generateId } from '@/lib/utils';
import { manualTransferProvider } from './manualProvider';
import { buildSubscription } from '../subscriptions';
import type { AppUser, Course, Page, PaymentRequest, PaymentStatus, Subscription } from '@/types/models';
import type { CreatePaymentInput, PaymentProvider, PaymentSubmission } from './types';

const { db } = backend;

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
  return paymentService.active.submit(input);
}

/** طلبات دفع الطالب — مستمع لحظي على طلبات الطالب نفسه فقط (مسموح) */
export function subscribeMyPaymentRequests(
  uid: string,
  next: (requests: PaymentRequest[]) => void,
  error?: (error: Error) => void,
): Unsubscribe {
  return db.onSnapshot<PaymentRequest>(
    db.query(db.collection('paymentRequests'), where('uid', '==', uid), orderBy('createdAt', 'desc'), limit(50)),
    (snap) => {
      const docs = 'docs' in snap ? snap.docs : [];
      next(docs.map((doc) => doc.data() as PaymentRequest));
    },
    error,
  );
}

export async function getMyPaymentRequests(uid: string): Promise<PaymentRequest[]> {
  const snap = await db.getDocs<PaymentRequest>(
    db.query(db.collection('paymentRequests'), where('uid', '==', uid), orderBy('createdAt', 'desc'), limit(50)),
  );
  return snap.docs.map((doc) => doc.data() as PaymentRequest);
}

export async function hasPendingRequest(uid: string, courseId: string): Promise<boolean> {
  const snap = await db.getDocs<PaymentRequest>(
    db.query(
      db.collection('paymentRequests'),
      where('uid', '==', uid),
      where('courseId', '==', courseId),
      where('status', '==', 'pending'),
    ),
  );
  return !snap.empty;
}

export async function getPaymentRequest(id: string): Promise<PaymentRequest | null> {
  const snap = await db.getDoc<PaymentRequest>(db.doc(`paymentRequests/${id}`));
  return snap.data() ?? null;
}

/** قائمة طلبات الدفع للأدمن — ترقيم صفحات بالمؤشر */
export async function getPaymentRequestsPage(
  status: PaymentStatus,
  cursor: unknown[] | null,
  pageSize: number,
): Promise<Page<PaymentRequest>> {
  const constraints: QueryConstraint[] = [
    where('status', '==', status),
    orderBy('createdAt', 'desc'),
    limit(pageSize + 1),
  ];
  if (cursor) constraints.push(startAfter(...cursor));
  const snap = await db.getDocs<PaymentRequest>(db.query(db.collection('paymentRequests'), ...constraints));
  const hasMore = snap.size > pageSize;
  const docs = snap.docs.slice(0, pageSize);
  const last = docs[docs.length - 1]?.data();
  return {
    items: docs.map((doc) => doc.data() as PaymentRequest),
    cursor: hasMore && last ? [last.createdAt] : null,
    hasMore,
  };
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
