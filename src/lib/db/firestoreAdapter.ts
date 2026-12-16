import {
  addDoc,
  arrayRemove,
  arrayUnion,
  average,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getAggregateFromServer,
  getCountFromServer,
  getDoc,
  getDocs,
  getDocsFromServer as fsGetDocsFromServer,
  getFirestore,
  increment,
  initializeFirestore,
  limit as limitTo,
  onSnapshot,
  orderBy,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  Timestamp as FirestoreTimestamp,
  type Firestore,
  type QueryConstraint as FirestoreConstraint,
} from 'firebase/firestore';
import { getFirebaseApp } from '@/lib/firebaseApp';
import {
  isDocRef,
  isSentinel,
  lastSegment,
  type Db,
  type DocData,
  type DocRef,
  type DocSnapshot,
  type QueryRef,
  type QuerySnapshot,
  type Sentinel,
  type Transaction,
  type WriteBatch,
} from './types';

function createFirestore(): Firestore {
  const app = getFirebaseApp();
  try {
    // تخزين محلي دائم: يسرّع القراءة المتكررة ويجعل التصفح يعمل مع ضعف الشبكة
    return initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  } catch {
    return getFirestore(app);
  }
}

const firestore = createFirestore();

/** تحويل القيم الخاصة (serverTimestamp / increment …) إلى ما تفهمه Firestore */
function mapValue(value: unknown): unknown {
  if (isSentinel(value)) {
    const sentinel = value as Sentinel;
    switch (sentinel.__sentinel) {
      case 'serverTimestamp':
        return serverTimestamp();
      case 'increment':
        return increment(sentinel.by);
      case 'arrayUnion':
        return arrayUnion(...sentinel.values);
      case 'arrayRemove':
        return arrayRemove(...sentinel.values);
      case 'delete':
        return deleteField();
    }
  }
  if (Array.isArray(value)) return value.map(mapValue);
  if (
    value &&
    typeof value === 'object' &&
    !(value instanceof Date) &&
    typeof (value as { toMillis?: unknown }).toMillis !== 'function'
  ) {
    const out: DocData = {};
    for (const [key, item] of Object.entries(value as DocData)) {
      if (item === undefined) continue;
      out[key] = mapValue(item);
    }
    return out;
  }
  return value;
}

function toConstraints(constraints: QueryRef['constraints']): FirestoreConstraint[] {
  return constraints.map((c) => {
    switch (c.type) {
      case 'where':
        return where(c.field, c.op, c.value);
      case 'orderBy':
        return orderBy(c.field, c.dir);
      case 'limit':
        return limitTo(c.n);
      case 'startAfter':
        return startAfter(...c.values);
    }
  });
}

function docSnapshot<T>(
  path: string,
  snap: { id: string; exists: () => boolean; data: () => unknown },
): DocSnapshot<T> {
  return {
    id: snap.id,
    path,
    exists: snap.exists(),
    data: () => (snap.exists() ? (snap.data() as T) : undefined),
  };
}

/* عدّاد قراءات Firestore — للقياس فقط، مقفول في الإنتاج
   يُفتح للتشخيص بـ localStorage.setItem('el-shamy:debug-reads', '1') ثم إعادة تحميل الصفحة */
type ReadLog = { kind: string; path: string; n: number };
function readsEnabled(): boolean {
  if (import.meta.env.DEV) return true;
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem('el-shamy:debug-reads') === '1';
  } catch {
    return false;
  }
}
function countReads(kind: string, path: string, n: number) {
  if (typeof window === 'undefined') return;
  if (!readsEnabled()) return;
  const w = window as unknown as { __fsReads?: { total: number; log: ReadLog[] } };
  if (!w.__fsReads) w.__fsReads = { total: 0, log: [] };
  w.__fsReads.total += n;
  w.__fsReads.log.push({ kind, path, n });
}

export const db: Db = {
  Timestamp: FirestoreTimestamp,

  collection(path: string) {
    const clean = path.replace(/\/+$/, '');
    return { path: clean, id: lastSegment(clean) };
  },

  doc(path: string) {
    const clean = path.replace(/\/+$/, '');
    return { path: clean, id: lastSegment(clean) };
  },

  query(collectionRef, ...constraints) {
    return { path: collectionRef.path, constraints };
  },


  async getDoc<T = DocData>(ref: DocRef): Promise<DocSnapshot<T>> {
    const snap = await getDoc(doc(firestore, ref.path));
    countReads('doc', ref.path, snap.exists() ? 1 : 0);
    return docSnapshot<T>(ref.path, snap);
  },

  async getDocs<T = DocData>(q: QueryRef): Promise<QuerySnapshot<T>> {
    const built = query(collection(firestore, q.path), ...toConstraints(q.constraints));
    const snap = await getDocs(built);
    countReads('query', q.path, snap.docs.length);
    const docs = snap.docs.map((d) => docSnapshot<T>(d.ref.path, d));
    return { docs, size: docs.length, empty: docs.length === 0 };
  },

  async getDocsFromServer<T = DocData>(q: QueryRef): Promise<QuerySnapshot<T>> {
    const built = query(collection(firestore, q.path), ...toConstraints(q.constraints));
    const snap = await fsGetDocsFromServer(built);
    countReads('query', q.path, snap.docs.length);
    const docs = snap.docs.map((d) => docSnapshot<T>(d.ref.path, d));
    return { docs, size: docs.length, empty: docs.length === 0 };
  },

  async setDoc(ref, data, options) {
    await setDoc(doc(firestore, ref.path), mapValue(data) as DocData, { merge: options?.merge ?? false });
  },

  async updateDoc(ref, data) {
    await updateDoc(doc(firestore, ref.path), mapValue(data) as DocData);
  },

  async addDoc(collectionRef, data) {
    const created = await addDoc(collection(firestore, collectionRef.path), mapValue(data) as DocData);
    return { path: `${collectionRef.path}/${created.id}`, id: created.id };
  },

  async deleteDoc(ref) {
    await deleteDoc(doc(firestore, ref.path));
  },

  onSnapshot<T = DocData>(
    target: DocRef | QueryRef,
    next: (snapshot: DocSnapshot<T> | QuerySnapshot<T>) => void,
    error?: (error: Error) => void,
  ) {
    if (isDocRef(target)) {
      return onSnapshot(
        doc(firestore, target.path),
        (snap) => {
          countReads('listen-doc', target.path, snap.exists() ? 1 : 0);
          next(docSnapshot<T>(target.path, snap));
        },
        (err) => error?.(err),
      );
    }
    const built = query(collection(firestore, target.path), ...toConstraints(target.constraints));
    return onSnapshot(
      built,
      (snap) => {
        countReads('listen-query', target.path, snap.docs.length);
        const docs = snap.docs.map((d) => docSnapshot<T>(d.ref.path, d));
        next({ docs, size: docs.length, empty: docs.length === 0 });
      },
      (err) => error?.(err),
    );
  },

  batch(): WriteBatch {
    const batch = writeBatch(firestore);
    const api: WriteBatch = {
      set(ref, data, options) {
        batch.set(doc(firestore, ref.path), mapValue(data) as DocData, { merge: options?.merge ?? false });
        return api;
      },
      update(ref, data) {
        batch.update(doc(firestore, ref.path), mapValue(data) as DocData);
        return api;
      },
      delete(ref) {
        batch.delete(doc(firestore, ref.path));
        return api;
      },
      async commit() {
        await batch.commit();
      },
    };
    return api;
  },

  async runTransaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
    return runTransaction(firestore, async (fsTx) => {
      const tx: Transaction = {
        async get<R = DocData>(ref: DocRef) {
          const snap = await fsTx.get(doc(firestore, ref.path));
          return docSnapshot<R>(ref.path, snap);
        },
        set(ref, data, options) {
          fsTx.set(doc(firestore, ref.path), mapValue(data) as DocData, { merge: options?.merge ?? false });
          return tx;
        },
        update(ref, data) {
          fsTx.update(doc(firestore, ref.path), mapValue(data) as DocData);
          return tx;
        },
        delete(ref) {
          fsTx.delete(doc(firestore, ref.path));
          return tx;
        },
      };
      return fn(tx);
    });
  },

  serverTimestamp: () => ({ __sentinel: 'serverTimestamp' }),
  increment: (by) => ({ __sentinel: 'increment', by }),
  arrayUnion: (...values) => ({ __sentinel: 'arrayUnion', values }),
  arrayRemove: (...values) => ({ __sentinel: 'arrayRemove', values }),
  deleteField: () => ({ __sentinel: 'delete' }),

  async getCount(q: QueryRef): Promise<number> {
    const built = query(collection(firestore, q.path), ...toConstraints(q.constraints));
    const snap = await getCountFromServer(built);
    return snap.data().count;
  },

  async getAverage(q: QueryRef, field: string): Promise<number | null> {
    const built = query(collection(firestore, q.path), ...toConstraints(q.constraints));
    const snap = await getAggregateFromServer(built, { average: average(field) });
    return snap.data().average ?? null;
  },
};
