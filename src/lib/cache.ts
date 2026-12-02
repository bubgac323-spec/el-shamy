import { STORAGE_KEYS } from './constants';
import { deserializeValue, serializeValue } from './db/codec';

interface CacheEntry<T> {
  v: T;
  t: number;
}

const memory = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function storageKey(key: string): string {
  return `${STORAGE_KEYS.cachePrefix}${key}`;
}

/** يقرأ القيمة من الكاش إذا كانت ما زالت صالحة */
export function readCache<T>(key: string, ttlMs: number): T | null {
  const now = Date.now();
  const mem = memory.get(key);
  if (mem && now - mem.t < ttlMs) return mem.v as T;
  const raw = storage()?.getItem(storageKey(key));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as CacheEntry<unknown>;
    if (now - parsed.t < ttlMs) {
      const value = deserializeValue(parsed.v) as T;
      memory.set(key, { v: value, t: parsed.t });
      return value;
    }
  } catch {
    // كاش تالف — يُتجاهل
  }
  return null;
}

export function writeCache<T>(key: string, value: T): void {
  const entry: CacheEntry<T> = { v: value, t: Date.now() };
  memory.set(key, entry);
  try {
    storage()?.setItem(storageKey(key), JSON.stringify({ v: serializeValue(value), t: entry.t }));
  } catch {
    // امتلاء التخزين المحلي — الكاش في الذاكرة يكفي
  }
}

/**
 * كاش بصلاحية زمنية (TTL) للبيانات شبه الثابتة.
 * يمنع تكرار استعلامات Firestore عند كل تنقّل ويقلّل التكلفة تحت الضغط العالي.
 */
export async function cachedFetch<T>(key: string, ttlMs: number, fetcher: () => Promise<T>): Promise<T> {
  const cached = readCache<T>(key, ttlMs);
  if (cached !== null) return cached;

  const existing = inflight.get(key);
  if (existing) return existing as Promise<T>;

  const promise = fetcher()
    .then((value) => {
      writeCache(key, value);
      inflight.delete(key);
      return value;
    })
    .catch((error: unknown) => {
      inflight.delete(key);
      throw error;
    });

  inflight.set(key, promise);
  return promise;
}

export function invalidateCache(prefix: string): void {
  for (const key of [...memory.keys()]) {
    if (key.startsWith(prefix)) memory.delete(key);
  }
  const store = storage();
  if (!store) return;
  const keys: string[] = [];
  for (let i = 0; i < store.length; i += 1) {
    const key = store.key(i);
    if (key && key.startsWith(storageKey(prefix))) keys.push(key);
  }
  for (const key of keys) store.removeItem(key);
}
