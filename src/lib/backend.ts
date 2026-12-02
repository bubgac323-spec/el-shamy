import { initFirebaseApp, resolveFirebaseConfig, type FirebaseConfig } from './firebaseApp';
import type { Db } from './db/types';
import type { AuthAdapter } from './auth/types';
import type { StorageAdapter } from './storage/types';

export type BackendMode = 'firebase' | 'demo';

export interface Backend {
  mode: BackendMode;
  db: Db;
  auth: AuthAdapter;
  storage: StorageAdapter;
  firebaseConfig: FirebaseConfig | null;
}

/**
 * يختار backend المنصة مرة واحدة عند التحميل:
 *  - Firebase: عند وجود إعدادات المشروع (متغيرات البيئة أو إعدادات Hosting التلقائية)
 *  - Demo: بدون إعدادات ← معاينة محلية كاملة الوظائف ببيانات تجريبية
 */
const config = await resolveFirebaseConfig();
if (config) initFirebaseApp(config);

const [dbModule, authModule, storageModule] = config
  ? await Promise.all([
      import('./db/firestoreAdapter'),
      import('./auth/firebaseAuth'),
      import('./storage/firebaseStorage'),
    ])
  : await Promise.all([import('./db/demoAdapter'), import('./auth/demoAuth'), import('./storage/demoStorage')]);

if (!config) {
  // محاكاة Cloud Functions (التصحيح التلقائي ونقاط الحضور) في وضع المعاينة
  await import('./demo/functions');
}

export const backend: Backend = {
  mode: config ? 'firebase' : 'demo',
  db: dbModule.db,
  auth: authModule.auth,
  storage: storageModule.storage,
  firebaseConfig: config,
};

export const isDemoMode = backend.mode === 'demo';
