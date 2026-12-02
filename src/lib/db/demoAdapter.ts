import { DemoStore, toSnapshot, type DemoWrite } from '@/lib/demo/engine';
import { seedDemoData } from '@/lib/demo/seed';
import { DemoTimestamp } from '@/lib/demo/timestamp';
import { generateId } from '@/lib/utils';
import {
  isDocRef,
  lastSegment,
  parentPath,
  where,
  orderBy,
  limit,
  startAfter,
  type Db,
  type DocData,
  type DocRef,
  type DocSnapshot,
  type QueryRef,
  type QuerySnapshot,
  type Transaction,
  type WriteBatch,
} from './types';

export const store = new DemoStore('el-shamy:demo:store:v1', seedDemoData);

let writeHook: ((path: string) => void) | null = null;

/** يُستخدم لمحاكاة Cloud Functions بعد كل كتابة (تصحيح الامتحانات ونقاط الحضور) */
export function setDemoWriteHook(hook: (path: string) => void): void {
  writeHook = hook;
}

function afterWrite(path: string): void {
  writeHook?.(path);
}

export const db: Db = {
  Timestamp: DemoTimestamp,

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

  async getDoc(ref) {
    await Promise.resolve();
    return toSnapshot(ref.path, store.get(ref.path));
  },

  async getDocs<T = DocData>(q: QueryRef): Promise<QuerySnapshot<T>> {
    await Promise.resolve();
    const docs = store.query(q.path, q.constraints) as DocSnapshot<T>[];
    return { docs, size: docs.length, empty: docs.length === 0 };
  },

  async setDoc(ref, data, options) {
    await Promise.resolve();
    store.set(ref.path, data, options?.merge ?? false);
    afterWrite(ref.path);
  },

  async updateDoc(ref, data) {
    await Promise.resolve();
    store.update(ref.path, data);
    afterWrite(ref.path);
  },

  async addDoc(collectionRef, data) {
    await Promise.resolve();
    const id = generateId();
    const path = `${collectionRef.path}/${id}`;
    store.set(path, data, false);
    afterWrite(path);
    return { path, id };
  },

  async deleteDoc(ref) {
    await Promise.resolve();
    store.delete(ref.path);
    afterWrite(ref.path);
  },

  onSnapshot<T = DocData>(
    target: DocRef | QueryRef,
    next: (snapshot: DocSnapshot<T> | QuerySnapshot<T>) => void,
    error?: (error: Error) => void,
  ) {
    let active = true;
    const emit = () => {
      if (!active) return;
      try {
        if (isDocRef(target)) {
          next(toSnapshot<T>(target.path, store.get(target.path)));
        } else {
          const docs = store.query(target.path, target.constraints) as DocSnapshot<T>[];
          next({ docs, size: docs.length, empty: docs.length === 0 });
        }
      } catch (err) {
        error?.(err instanceof Error ? err : new Error(String(err)));
      }
    };
    queueMicrotask(emit);
    const off = store.subscribe((path) => {
      if (isDocRef(target)) {
        if (path === target.path) emit();
      } else if (parentPath(path) === target.path) {
        emit();
      }
    });
    return () => {
      active = false;
      off();
    };
  },

  batch(): WriteBatch {
    const writes: DemoWrite[] = [];
    const api: WriteBatch = {
      set(ref: DocRef, data: object, options) {
        writes.push({ path: ref.path, op: 'set', data, merge: options?.merge ?? false });
        return api;
      },
      update(ref, data) {
        writes.push({ path: ref.path, op: 'update', data });
        return api;
      },
      delete(ref) {
        writes.push({ path: ref.path, op: 'delete' });
        return api;
      },
      async commit() {
        await Promise.resolve();
        store.applyAll(writes);
        for (const write of writes) afterWrite(write.path);
      },
    };
    return api;
  },

  async runTransaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
    const writes: DemoWrite[] = [];
    const tx: Transaction = {
      async get(ref) {
        await Promise.resolve();
        return toSnapshot(ref.path, store.preview(ref.path, writes));
      },
      set(ref, data, options) {
        writes.push({ path: ref.path, op: 'set', data, merge: options?.merge ?? false });
        return tx;
      },
      update(ref, data) {
        writes.push({ path: ref.path, op: 'update', data });
        return tx;
      },
      delete(ref) {
        writes.push({ path: ref.path, op: 'delete' });
        return tx;
      },
    };
    const result = await fn(tx);
    store.applyAll(writes);
    for (const write of writes) afterWrite(write.path);
    return result;
  },

  serverTimestamp: () => ({ __sentinel: 'serverTimestamp' }),
  increment: (by) => ({ __sentinel: 'increment', by }),
  arrayUnion: (...values) => ({ __sentinel: 'arrayUnion', values }),
  arrayRemove: (...values) => ({ __sentinel: 'arrayRemove', values }),
  deleteField: () => ({ __sentinel: 'delete' }),

  async getCount(q: QueryRef) {
    await Promise.resolve();
    return store.query(q.path, q.constraints).length;
  },

  async getAverage(q: QueryRef, field: string) {
    await Promise.resolve();
    const docs = store.query(q.path, q.constraints);
    const values = docs
      .map((doc) => doc.data()?.[field])
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
    if (values.length === 0) return null;
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  },
};

export { where, orderBy, limit, startAfter };
