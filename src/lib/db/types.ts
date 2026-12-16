/**
 * واجهة موحّدة لطبقة قاعدة البيانات.
 * التنفيذان: Firestore (للإنتاج) و Demo (معاينة محلية بدون إنترنت).
 * كل خدمات المنصة مكتوبة مرة واحدة فقط ضد هذه الواجهة.
 */

export interface Timestamp {
  readonly seconds: number;
  readonly nanoseconds: number;
  toDate(): Date;
  toMillis(): number;
  isEqual(other: Timestamp): boolean;
}

export interface TimestampCtor {
  now(): Timestamp;
  fromDate(date: Date): Timestamp;
  fromMillis(ms: number): Timestamp;
}

export type DocData = Record<string, unknown>;

export type WhereOp = '==' | '!=' | '<' | '<=' | '>' | '>=' | 'in' | 'array-contains';
export type OrderDir = 'asc' | 'desc';

export type QueryConstraint =
  | { readonly type: 'where'; readonly field: string; readonly op: WhereOp; readonly value: unknown }
  | { readonly type: 'orderBy'; readonly field: string; readonly dir: OrderDir }
  | { readonly type: 'limit'; readonly n: number }
  | { readonly type: 'startAfter'; readonly values: unknown[] };

export interface DocRef {
  readonly path: string;
  readonly id: string;
}

export interface CollectionRef {
  readonly path: string;
  readonly id: string;
}

export interface QueryRef {
  readonly path: string;
  readonly constraints: QueryConstraint[];
}

export interface DocSnapshot<T = DocData> {
  readonly id: string;
  readonly path: string;
  readonly exists: boolean;
  data(): T | undefined;
}

export interface QuerySnapshot<T = DocData> {
  readonly docs: DocSnapshot<T>[];
  readonly size: number;
  readonly empty: boolean;
}

export type Unsubscribe = () => void;

export type Sentinel =
  | { readonly __sentinel: 'serverTimestamp' }
  | { readonly __sentinel: 'increment'; readonly by: number }
  | { readonly __sentinel: 'arrayUnion'; readonly values: unknown[] }
  | { readonly __sentinel: 'arrayRemove'; readonly values: unknown[] }
  | { readonly __sentinel: 'delete' };

export function isSentinel(value: unknown): value is Sentinel {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { __sentinel?: unknown }).__sentinel === 'string'
  );
}

export const serverTimestamp = (): Sentinel => ({ __sentinel: 'serverTimestamp' });
export const increment = (by: number): Sentinel => ({ __sentinel: 'increment', by });
export const arrayUnion = (...values: unknown[]): Sentinel => ({ __sentinel: 'arrayUnion', values });
export const arrayRemove = (...values: unknown[]): Sentinel => ({ __sentinel: 'arrayRemove', values });
export const deleteField = (): Sentinel => ({ __sentinel: 'delete' });

export const where = (field: string, op: WhereOp, value: unknown): QueryConstraint => ({
  type: 'where',
  field,
  op,
  value,
});
export const orderBy = (field: string, dir: OrderDir = 'asc'): QueryConstraint => ({
  type: 'orderBy',
  field,
  dir,
});
export const limit = (n: number): QueryConstraint => ({ type: 'limit', n });
export const startAfter = (...values: unknown[]): QueryConstraint => ({ type: 'startAfter', values });

export interface SetOptions {
  merge?: boolean;
}

export interface WriteBatch {
  set(ref: DocRef, data: object, options?: SetOptions): WriteBatch;
  update(ref: DocRef, data: object): WriteBatch;
  delete(ref: DocRef): WriteBatch;
  commit(): Promise<void>;
}

export interface Transaction {
  get<T = DocData>(ref: DocRef): Promise<DocSnapshot<T>>;
  set(ref: DocRef, data: object, options?: SetOptions): Transaction;
  update(ref: DocRef, data: object): Transaction;
  delete(ref: DocRef): Transaction;
}

export interface Db {
  readonly Timestamp: TimestampCtor;
  collection(path: string): CollectionRef;
  doc(path: string): DocRef;
  query(collection: CollectionRef, ...constraints: QueryConstraint[]): QueryRef;

  getDoc<T = DocData>(ref: DocRef): Promise<DocSnapshot<T>>;
  getDocs<T = DocData>(query: QueryRef): Promise<QuerySnapshot<T>>;
  /** قراءة من السيرفر مباشرة، بتتخطى الكاش المحلي — للقرارات اللي مينفعش تتبني على نتيجة كاش فاضية */
  getDocsFromServer<T = DocData>(query: QueryRef): Promise<QuerySnapshot<T>>;
  setDoc(ref: DocRef, data: object, options?: SetOptions): Promise<void>;
  updateDoc(ref: DocRef, data: object): Promise<void>;
  addDoc(collection: CollectionRef, data: object): Promise<DocRef>;
  deleteDoc(ref: DocRef): Promise<void>;

  onSnapshot<T = DocData>(
    target: DocRef | QueryRef,
    next: (snapshot: DocSnapshot<T> | QuerySnapshot<T>) => void,
    error?: (error: Error) => void,
  ): Unsubscribe;

  batch(): WriteBatch;
  runTransaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T>;

  serverTimestamp(): Sentinel;
  increment(by: number): Sentinel;
  arrayUnion(...values: unknown[]): Sentinel;
  arrayRemove(...values: unknown[]): Sentinel;
  deleteField(): Sentinel;

  getCount(query: QueryRef): Promise<number>;
  getAverage(query: QueryRef, field: string): Promise<number | null>;
}

export function isDocRef(target: DocRef | QueryRef): target is DocRef {
  return !('constraints' in target);
}

export function lastSegment(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 1] ?? '';
}

export function parentPath(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx === -1 ? '' : path.slice(0, idx);
}
