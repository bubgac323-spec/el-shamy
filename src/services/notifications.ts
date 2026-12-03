import { backend } from '@/lib/backend';
import { where, type Unsubscribe } from '@/lib/db/types';
import { byNewest } from '@/lib/db/clientQuery';
import type { AppNotification } from '@/types/models';

const { db } = backend;

const byNewestNotification = byNewest<AppNotification>('createdAt');

/** مستمع على إشعارات الطالب غير المقروءة — استعلام واحد فقط (read)؛ الترتيب في المتصفح */
export function subscribeNotifications(
  uid: string,
  next: (notifications: AppNotification[]) => void,
  error?: (error: Error) => void,
): Unsubscribe {
  return db.onSnapshot<AppNotification>(
    db.query(db.collection(`notifications/${uid}/items`), where('read', '==', false)),
    (snap) => {
      const docs = 'docs' in snap ? snap.docs : [];
      next(docs.map((doc) => doc.data() as AppNotification).sort(byNewestNotification).slice(0, 20));
    },
    error,
  );
}

export async function getNotifications(uid: string): Promise<AppNotification[]> {
  const snap = await db.getDocs<AppNotification>(db.query(db.collection(`notifications/${uid}/items`)));
  return snap.docs.map((doc) => doc.data() as AppNotification).sort(byNewestNotification).slice(0, 30);
}

export async function markNotificationRead(uid: string, id: string): Promise<void> {
  await db.updateDoc(db.doc(`notifications/${uid}/items/${id}`), { read: true });
}

export async function markAllNotificationsRead(uid: string): Promise<void> {
  const snap = await db.getDocs<AppNotification>(
    db.query(db.collection(`notifications/${uid}/items`), where('read', '==', false)),
  );
  if (snap.empty) return;
  for (let i = 0; i < snap.docs.length; i += 400) {
    const batch = db.batch();
    for (const doc of snap.docs.slice(i, i + 400)) batch.update(db.doc(doc.path), { read: true });
    await batch.commit();
  }
}
