import type { StorageAdapter } from './types';

const DB_NAME = 'el-shamy-demo-files';
const STORE_NAME = 'files';

/** مسار ← data URL */
const memory = new Map<string, string>();

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE_NAME);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

const ready = (async () => {
  const database = await openDatabase();
  if (!database) return;
  await new Promise<void>((resolve) => {
    try {
      const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (cursor) {
          memory.set(String(cursor.key), String(cursor.value));
          cursor.continue();
        } else {
          resolve();
        }
      };
      request.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
})();

function persist(path: string, value: string | null): void {
  void openDatabase().then((database) => {
    if (!database) return;
    try {
      const store = database.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME);
      if (value === null) store.delete(path);
      else store.put(value, path);
    } catch {
      // التخزين الدائم اختياري في وضع المعاينة
    }
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('تعذّر قراءة الملف.'));
    reader.readAsDataURL(blob);
  });
}

export const storage: StorageAdapter = {
  async upload(path, blob, _contentType, onProgress) {
    await ready;
    onProgress?.(60);
    const dataUrl = await blobToDataUrl(blob);
    memory.set(path, dataUrl);
    persist(path, dataUrl);
    onProgress?.(100);
    return dataUrl;
  },

  async getUrl(path) {
    await ready;
    if (/^(https?:|data:|blob:|\/)/.test(path)) return path;
    const url = memory.get(path);
    if (!url) throw new Error('الملف غير متاح حالياً.');
    return url;
  },

  async remove(path) {
    await ready;
    memory.delete(path);
    persist(path, null);
  },
};
