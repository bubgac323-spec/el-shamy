import { backend } from '@/lib/backend';
import { where, type DocData, type Timestamp, type Unsubscribe } from '@/lib/db/types';
import { timeOf } from '@/lib/db/clientQuery';
import type { AppUser, Course, Subscription, SubscriptionSource } from '@/types/models';

const { db } = backend;

export function isSubscriptionActive(subscription: Subscription | null | undefined): boolean {
  if (!subscription || subscription.status !== 'active') return false;
  return subscription.endAt.toMillis() > Date.now();
}

/** يحسب تاريخ الانتهاء: شهر واحد للكورس الشهري أو المدة المحددة للكورس بالترم/العام */
export function computeSubscriptionEnd(from: Date, course: Pick<Course, 'subscriptionType' | 'durationMonths'>): Date {
  const end = new Date(from.getTime());
  const months = course.subscriptionType === 'monthly' ? 1 : Math.max(1, Math.round(course.durationMonths || 1));
  end.setMonth(end.getMonth() + months);
  return end;
}

export function formatMonths(months: number): string {
  const value = Math.max(1, Math.round(months));
  if (value === 1) return 'شهر واحد';
  if (value === 2) return 'شهرين';
  if (value <= 10) return `${value} شهور`;
  return `${value} شهراً`;
}

export function subscriptionDurationLabel(course: Pick<Course, 'subscriptionType' | 'durationMonths'>): string {
  if (course.subscriptionType === 'monthly') return 'شهر واحد';
  return `${formatMonths(course.durationMonths)} من تاريخ التفعيل`;
}

export async function getSubscription(uid: string, courseId: string): Promise<Subscription | null> {
  const snap = await db.getDoc<Subscription>(db.doc(`subscriptions/${uid}_${courseId}`));
  return snap.data() ?? null;
}

export async function getMySubscriptions(uid: string): Promise<Subscription[]> {
  const snap = await db.getDocs<Subscription>(db.query(db.collection('subscriptions'), where('uid', '==', uid)));
  return snap.docs.map((doc) => doc.data() as Subscription);
}

/**
 * نفس الاستعلام بس من السيرفر مباشرة.
 * صفحة الكورس وصفحة المحاضرة بتقرر «مشترك / اشترك» من النتيجة دي، فمينفعش تتبني على كاش فاضي.
 */
export async function getMySubscriptionsFromServer(uid: string): Promise<Subscription[]> {
  const snap = await db.getDocsFromServer<Subscription>(
    db.query(db.collection('subscriptions'), where('uid', '==', uid)),
  );
  return snap.docs.map((doc) => doc.data() as Subscription);
}

/**
 * اشتراكات الطالب — مستمع لحظي (نفس أسلوب subscribeMyPaymentRequests).
 * يُستخدم في لوحة الطالب حتى يظهر الكورس بعد التفعيل (كود أو دفع) بلا ريفريش.
 */
export function subscribeMySubscriptions(
  uid: string,
  next: (subscriptions: Subscription[]) => void,
  error?: (error: Error) => void,
): Unsubscribe {
  return db.onSnapshot<Subscription>(
    db.query(db.collection('subscriptions'), where('uid', '==', uid)),
    (snap) => {
      const docs = 'docs' in snap ? snap.docs : [];
      next(docs.map((doc) => doc.data() as Subscription));
    },
    error,
  );
}

export interface ActivateSubscriptionParams {
  user: Pick<AppUser, 'uid' | 'name' | 'phone'>;
  course: Pick<Course, 'id' | 'title' | 'subscriptionType' | 'durationMonths'>;
  source: SubscriptionSource;
  paymentRequestId: string | null;
}

/** يبني بيانات الاشتراك: يمدّد الاشتراك النشط إن وجد، وإلا يبدأ من الآن */
export function buildSubscription(
  params: ActivateSubscriptionParams & { existing: Subscription | null; now: Date },
): Subscription {
  const { existing, user, course, source, paymentRequestId, now } = params;
  const active = isSubscriptionActive(existing);
  const base = active && existing ? existing.endAt.toDate() : now;
  return {
    id: `${user.uid}_${course.id}`,
    uid: user.uid,
    userName: user.name,
    userPhone: user.phone,
    courseId: course.id,
    courseTitle: course.title,
    status: 'active',
    startAt: active && existing ? existing.startAt : db.Timestamp.fromDate(now),
    endAt: db.Timestamp.fromDate(computeSubscriptionEnd(base, course)),
    source,
    paymentRequestId,
    createdAt: existing?.createdAt ?? (db.serverTimestamp() as unknown as Timestamp),
    updatedAt: db.serverTimestamp() as unknown as Timestamp,
  };
}

/** تفعيل اشتراك يدوياً (لطالب دفع كاش في السنتر مثلاً) */
export async function activateSubscription(params: ActivateSubscriptionParams): Promise<Subscription> {
  const ref = db.doc(`subscriptions/${params.user.uid}_${params.course.id}`);
  const snap = await db.getDoc<Subscription>(ref);
  const subscription = buildSubscription({ ...params, existing: snap.data() ?? null, now: new Date() });
  await db.setDoc(ref, subscription as unknown as DocData, { merge: true });
  return subscription;
}

export async function cancelSubscription(subscriptionId: string): Promise<void> {
  await db.updateDoc(db.doc(`subscriptions/${subscriptionId}`), {
    status: 'cancelled',
    updatedAt: db.serverTimestamp(),
  });
}

/** عدد الاشتراكات النشطة غير المنتهية — استعلام واحد فقط (status)؛ تاريخ الانتهاء يُفحص في المتصفح */
export async function countActiveSubscriptions(): Promise<number> {
  const snap = await db.getDocs<Subscription>(db.query(db.collection('subscriptions'), where('status', '==', 'active')));
  const now = Date.now();
  return snap.docs.filter((doc) => timeOf(doc.data()?.endAt) > now).length;
}
