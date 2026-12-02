import { isSentinel, lastSegment, parentPath, type DocData, type DocSnapshot, type QueryConstraint } from '@/lib/db/types';
import { PlainTimestamp, deserializeValue, isTimestampLike, serializeValue } from '@/lib/db/codec';

export type StoreListener = (path: string) => void;

type OrderConstraint = Extract<QueryConstraint, { type: 'orderBy' }>;
type WhereConstraint = Extract<QueryConstraint, { type: 'where' }>;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && !isTimestampLike(value);
}

function rank(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return 1;
  if (isTimestampLike(value)) return 2;
  if (typeof value === 'string') return 3;
  if (typeof value === 'boolean') return 4;
  return 5;
}

/** ترتيب القيم بنفس منطق Firestore: null < أرقام < طوابع زمنية < نصوص < booleans */
export function compareValues(a: unknown, b: unknown): number {
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  switch (ra) {
    case 0:
      return 0;
    case 1:
      return (a as number) - (b as number);
    case 2:
      return (a as PlainTimestamp).toMillis() - (b as PlainTimestamp).toMillis();
    case 3: {
      const sa = a as string;
      const sb = b as string;
      return sa < sb ? -1 : sa > sb ? 1 : 0;
    }
    case 4:
      return a === b ? 0 : a ? 1 : -1;
    default:
      return 0;
  }
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  return JSON.stringify(serializeValue(a)) === JSON.stringify(serializeValue(b));
}

function fieldOf(data: DocData, field: string): unknown {
  if (!field.includes('.')) return data[field];
  let current: unknown = data;
  for (const part of field.split('.')) {
    if (!isPlainObject(current)) return undefined;
    current = current[part];
  }
  return current;
}

function resolveValue(value: unknown, current: unknown): unknown {
  if (isSentinel(value)) {
    switch (value.__sentinel) {
      case 'serverTimestamp':
        return PlainTimestamp.now();
      case 'increment':
        return (typeof current === 'number' ? current : 0) + value.by;
      case 'arrayUnion': {
        const list = Array.isArray(current) ? current : [];
        const additions = value.values.filter((v) => !list.some((x) => deepEqual(x, v)));
        return [...list, ...additions];
      }
      case 'arrayRemove': {
        const list = Array.isArray(current) ? current : [];
        return list.filter((x) => !value.values.some((v) => deepEqual(x, v)));
      }
      case 'delete':
        return undefined;
    }
  }
  if (Array.isArray(value)) return value.map((item) => resolveValue(item, undefined));
  if (isPlainObject(value)) {
    const base = isPlainObject(current) ? current : {};
    const out: DocData = {};
    for (const [key, item] of Object.entries(value)) {
      const resolved = resolveValue(item, base[key]);
      if (resolved !== undefined) out[key] = resolved;
    }
    return out;
  }
  return value;
}

function matches(data: DocData, constraint: WhereConstraint): boolean {
  const value = fieldOf(data, constraint.field);
  const target = constraint.value;
  switch (constraint.op) {
    case '==':
      return target === null ? value === undefined || value === null : value !== undefined && deepEqual(value, target);
    case '!=':
      return target === null ? value !== undefined && value !== null : value !== undefined && !deepEqual(value, target);
    case '<':
      return value !== undefined && compareValues(value, target) < 0;
    case '<=':
      return value !== undefined && compareValues(value, target) <= 0;
    case '>':
      return value !== undefined && compareValues(value, target) > 0;
    case '>=':
      return value !== undefined && compareValues(value, target) >= 0;
    case 'in':
      return Array.isArray(target) && value !== undefined && target.some((item) => deepEqual(value, item));
    case 'array-contains':
      return Array.isArray(value) && value.some((item) => deepEqual(item, target));
  }
}

function isAfterCursor(data: DocData, cursor: unknown[], orders: OrderConstraint[]): boolean {
  for (let i = 0; i < orders.length; i += 1) {
    const order = orders[i];
    const cmp = compareValues(fieldOf(data, order.field), cursor[i]);
    if (cmp !== 0) return order.dir === 'asc' ? cmp > 0 : cmp < 0;
  }
  return false;
}

export function toSnapshot<T>(path: string, data: DocData | undefined): DocSnapshot<T> {
  return {
    id: lastSegment(path),
    path,
    exists: data !== undefined,
    data: () => data as T | undefined,
  };
}

function clone(data: DocData): DocData {
  return deserializeValue(serializeValue(data)) as DocData;
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export interface DemoWrite {
  path: string;
  op: 'set' | 'update' | 'delete';
  data?: object;
  merge?: boolean;
}

export class NotFoundError extends Error {
  constructor(path: string) {
    super(`المستند غير موجود: ${path}`);
    this.name = 'NotFoundError';
  }
}

/**
 * مخزن مستندات محلي يحاكي سلوك Firestore (مجموعات، استعلامات، مستمعون، معاملات)
 * ويُحفظ في localStorage. يُستخدم في وضع المعاينة فقط.
 */
export class DemoStore {
  private docs = new Map<string, DocData>();
  private listeners = new Set<StoreListener>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly storageKey: string,
    private readonly seed: (store: DemoStore) => void,
  ) {
    this.load();
  }

  private load(): void {
    const raw = safeStorage()?.getItem(this.storageKey);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        for (const [path, data] of Object.entries(parsed)) {
          if (isPlainObject(data)) this.docs.set(path, deserializeValue(data) as DocData);
        }
      } catch {
        this.docs.clear();
      }
    }
    if (!this.docs.has('__meta/seeded')) {
      this.reseed();
    }
  }

  reseed(): void {
    this.docs.clear();
    this.seed(this);
    this.docs.set('__meta/seeded', { at: PlainTimestamp.now() });
    this.persistNow();
    for (const path of [...this.docs.keys()]) this.notify(path);
  }

  /** كتابة مباشرة تُستخدم في بيانات البذرة */
  put(path: string, data: object): void {
    this.docs.set(path, clone(data as DocData));
  }

  get(path: string): DocData | undefined {
    const data = this.docs.get(path);
    return data ? clone(data) : undefined;
  }

  has(path: string): boolean {
    return this.docs.has(path);
  }

  set(path: string, data: object, merge: boolean): void {
    const current = merge ? (this.docs.get(path) ?? {}) : {};
    const next = resolveValue(data as DocData, current) as DocData;
    this.docs.set(path, next);
    this.changed(path);
  }

  update(path: string, data: object): void {
    const current = this.docs.get(path);
    if (!current) throw new NotFoundError(path);
    const next = { ...current, ...(resolveValue(data as DocData, current) as DocData) };
    this.docs.set(path, next);
    this.changed(path);
  }

  delete(path: string): void {
    this.docs.delete(path);
    this.changed(path);
  }

  /** يعرض حالة المستند بعد تطبيق كتابات معلّقة (قراءة داخل معاملة) */
  preview(path: string, writes: DemoWrite[]): DocData | undefined {
    let current = this.docs.get(path);
    for (const write of writes) {
      if (write.path !== path) continue;
      if (write.op === 'delete') {
        current = undefined;
      } else if (write.op === 'set') {
        const base = write.merge ? (current ?? {}) : {};
        current = resolveValue((write.data ?? {}) as DocData, base) as DocData;
      } else if (current) {
        current = { ...current, ...(resolveValue((write.data ?? {}) as DocData, current) as DocData) };
      }
    }
    return current ? clone(current) : undefined;
  }

  /** يطبّق مجموعة كتابات دفعة واحدة (batch / transaction) */
  applyAll(writes: DemoWrite[]): void {
    const changedPaths: string[] = [];
    for (const write of writes) {
      if (write.op === 'delete') {
        this.docs.delete(write.path);
      } else if (write.op === 'set') {
        const current = write.merge ? (this.docs.get(write.path) ?? {}) : {};
        this.docs.set(write.path, resolveValue((write.data ?? {}) as DocData, current) as DocData);
      } else {
        const current = this.docs.get(write.path);
        if (!current) throw new NotFoundError(write.path);
        this.docs.set(write.path, { ...current, ...(resolveValue((write.data ?? {}) as DocData, current) as DocData) });
      }
      changedPaths.push(write.path);
    }
    for (const path of changedPaths) this.changed(path);
  }

  query(collectionPath: string, constraints: QueryConstraint[]): DocSnapshot[] {
    let rows: Array<{ path: string; data: DocData }> = [];
    for (const [path, data] of this.docs) {
      if (parentPath(path) === collectionPath) rows.push({ path, data: clone(data) });
    }

    for (const constraint of constraints) {
      if (constraint.type === 'where') rows = rows.filter((row) => matches(row.data, constraint));
    }

    const orders = constraints.filter((c): c is OrderConstraint => c.type === 'orderBy');
    if (orders.length > 0) {
      rows = rows.filter((row) => orders.every((o) => fieldOf(row.data, o.field) !== undefined));
      rows.sort((a, b) => {
        for (const order of orders) {
          const cmp = compareValues(fieldOf(a.data, order.field), fieldOf(b.data, order.field));
          if (cmp !== 0) return order.dir === 'asc' ? cmp : -cmp;
        }
        return a.path < b.path ? -1 : 1;
      });
    } else {
      rows.sort((a, b) => (a.path < b.path ? -1 : 1));
    }

    const cursor = constraints.find((c) => c.type === 'startAfter');
    if (cursor && cursor.type === 'startAfter' && orders.length > 0) {
      const index = rows.findIndex((row) => isAfterCursor(row.data, cursor.values, orders));
      rows = index === -1 ? [] : rows.slice(index);
    }

    const lim = constraints.find((c) => c.type === 'limit');
    if (lim && lim.type === 'limit') rows = rows.slice(0, lim.n);

    return rows.map((row) => toSnapshot(row.path, row.data));
  }

  subscribe(listener: StoreListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private changed(path: string): void {
    this.scheduleSave();
    this.notify(path);
  }

  private notify(path: string): void {
    for (const listener of [...this.listeners]) listener(path);
  }

  private scheduleSave(): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.persistNow();
    }, 250);
  }

  private persistNow(): void {
    const storage = safeStorage();
    if (!storage) return;
    try {
      const serialized: Record<string, unknown> = {};
      for (const [path, data] of this.docs) serialized[path] = serializeValue(data);
      storage.setItem(this.storageKey, JSON.stringify(serialized));
    } catch (error) {
      console.warn('تعذّر حفظ بيانات المعاينة محلياً', error);
    }
  }
}
