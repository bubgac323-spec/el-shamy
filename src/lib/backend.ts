import { initFirebaseApp, resolveFirebaseConfig, type FirebaseConfig } from './firebaseApp';
import type { Db } from './db/types';
import type { AuthAdapter } from './auth/types';

export type BackendMode = 'firebase' | 'demo';

export interface Backend {
  mode: BackendMode;
  db: Db;
  auth: AuthAdapter;
  firebaseConfig: FirebaseConfig | null;
}

/**
 * يختار backend المنصة مرة واحدة عند التحميل:
 *  - Firebase: مشروع المنصة (أو متغيرات البيئة VITE_FIREBASE_*)
 *  - Demo: عند ضبط VITE_DEMO_MODE=1 ← معاينة محلية كاملة الوظائف ببيانات تجريبية
 */
const config = await resolveFirebaseConfig();
if (config) initFirebaseApp(config);

const [dbModule, authModule] = config
  ? await Promise.all([import('./db/firestoreAdapter'), import('./auth/firebaseAuth')])
  : await Promise.all([import('./db/demoAdapter'), import('./auth/demoAuth')]);

export const backend: Backend = {
  mode: config ? 'firebase' : 'demo',
  db: dbModule.db,
  auth: authModule.auth,
  firebaseConfig: config,
};

export const isDemoMode = backend.mode === 'demo';
