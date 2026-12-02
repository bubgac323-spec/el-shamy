import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { FIREBASE_PROJECT } from './firebaseProject';

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  /** غير مستخدم — المنصة لا تعتمد على Firebase Storage (الرفع عبارة عن روابط) */
  storageBucket?: string;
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
    throw new Error('Firebase غير مُهيّأ. تحقق من إعدادات المشروع في src/lib/firebaseProject.ts');
  }
  return app;
}

function isComplete(config: Partial<FirebaseConfig>): config is FirebaseConfig {
  return Boolean(
    config.apiKey &&
      config.authDomain &&
      config.projectId &&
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
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  };
  return isComplete(candidate) ? candidate : null;
}

/**
 * ترتيب اكتشاف الإعدادات:
 *  1) VITE_DEMO_MODE=1 ← وضع المعاينة المحلي ببيانات تجريبية (بدون Firebase)
 *  2) متغيرات البيئة VITE_FIREBASE_* (تشغيل المشروع على مشروع Firebase آخر)
 *  3) مشروع المنصة المضمّن في src/lib/firebaseProject.ts
 */
export async function resolveFirebaseConfig(): Promise<FirebaseConfig | null> {
  if (import.meta.env.VITE_DEMO_MODE === '1') return null;
  return fromEnv() ?? { ...FIREBASE_PROJECT };
}
