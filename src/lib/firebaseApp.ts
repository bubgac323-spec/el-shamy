import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

let app: FirebaseApp | null = null;

/** يُستدعى مرة واحدة قبل تحميل أي محوّل Firebase */
export function initFirebaseApp(config: FirebaseConfig): FirebaseApp {
  if (!app) {
    app = getApps().length > 0 ? getApp() : initializeApp(config);
  }
  return app;
}

export function getFirebaseApp(): FirebaseApp {
  if (!app) {
    throw new Error('Firebase غير مُهيّأ. أضف مفاتيح المشروع في ملف .env');
  }
  return app;
}

function isComplete(config: Partial<FirebaseConfig>): config is FirebaseConfig {
  return Boolean(
    config.apiKey &&
      config.authDomain &&
      config.projectId &&
      config.storageBucket &&
      config.messagingSenderId &&
      config.appId,
  );
}

function fromEnv(): FirebaseConfig | null {
  const env = import.meta.env;
  const candidate: Partial<FirebaseConfig> = {
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  };
  return isComplete(candidate) ? candidate : null;
}

/**
 * ترتيب اكتشاف الإعدادات:
 *  1) متغيرات البيئة VITE_FIREBASE_* (التطوير المحلي والنشر على أي استضافة)
 *  2) الإعدادات التلقائية التي يوفّرها Firebase Hosting على المسار /__/firebase/init.json
 *     (لذلك يكفي `firebase deploy` بدون كتابة أي مفاتيح)
 *  3) null ← يعمل الموقع في وضع المعاينة المحلي
 */
export async function resolveFirebaseConfig(): Promise<FirebaseConfig | null> {
  const envConfig = fromEnv();
  if (envConfig) return envConfig;
  if (import.meta.env.DEV || typeof window === 'undefined') return null;

  try {
    const response = await fetch('/__/firebase/init.json', { cache: 'no-store' });
    const contentType = response.headers.get('content-type') ?? '';
    if (!response.ok || !contentType.includes('application/json')) return null;
    const json = (await response.json()) as Partial<FirebaseConfig>;
    return isComplete(json) ? json : null;
  } catch {
    return null;
  }
}
