import { backend } from '@/lib/backend';
import { limit, orderBy, where, type Unsubscribe } from '@/lib/db/types';
import type { AppNotification } from '@/types/models';

const { db } = backend;

/** مستمع على إشعارات الطالب غير المقروءة (حد أقصى 20 مستنداً) */
export function subscribeNotifications(
  uid: string,
  next: (notifications: AppNotification[]) => void,
  error?: (error: Error) => void,
): Unsubscribe {
  return db.onSnapshot<AppNotification>(
    db.query(
      db.collection(`notifications/${uid}/items`),
      where('read', '==', false),
      orderBy('createdAt', 'desc'),
      limit(20),
    ),
    (snap) => {
      const docs = 'docs' in snap ? snap.docs : [];
      next(docs.map((doc) => doc.data() as AppNotification));
    },
    error,
  );
}

export async function getNotifications(uid: string): Promise<AppNotification[]> {
  const snap = await db.getDocs<AppNotification>(
    db.query(db.collection(`notifications/${uid}/items`), orderBy('createdAt', 'desc'), limit(30)),
  );
  return snap.docs.map((doc) => doc.data() as AppNotification);
}

export async function markNotificationRead(uid: string, id: string): Promise<void> {
  await db.updateDoc(db.doc(`notifications/${uid}/items/${id}`), { read: true });
}

export async function markAllNotificationsRead(uid: string): Promise<void> {
  const snap = await db.getDocs<AppNotification>(
    db.query(db.collection(`notifications/${uid}/items`), where('read', '==', false), limit(50)),
  );
  if (snap.empty) return;
  const batch = db.batch();
  for (const doc of snap.docs) batch.update(doc.path ? db.doc(doc.path) : db.doc(`notifications/${uid}/items/${doc.id}`), { read: true });
  await batch.commit();
}
