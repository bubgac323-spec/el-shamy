#!/usr/bin/env node
/**
 * ترقية حساب إلى "أدمن" (اختياري — يمكن عملها يدوياً من Firebase Console).
 *
 * التشغيل:
 *   npm install --no-save firebase-admin      # مرة واحدة؛ الحزمة غير مضافة إلى المشروع
 *   node scripts/set-admin.mjs <email-or-uid> [--key path/to/serviceAccountKey.json] [--project project-id]
 *
 * بدون --key يستخدم Application Default Credentials (مثلاً بعد: gcloud auth application-default login
 * أو داخل Google Cloud Shell).
 *
 * البديل اليدوي: Firebase Console ← Firestore Database ← users ← افتح مستند المستخدم ← غيّر role إلى admin.
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const args = { target: '', key: '', project: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const value = argv[i];
    if (value === '--key') args.key = argv[++i] ?? '';
    else if (value === '--project') args.project = argv[++i] ?? '';
    else if (!value.startsWith('--') && !args.target) args.target = value;
  }
  return args;
}

const { target, key, project } = parseArgs(process.argv.slice(2));
if (!target) {
  console.error('الاستخدام: node scripts/set-admin.mjs <email-or-uid> [--key serviceAccount.json] [--project project-id]');
  process.exit(1);
}

let admin;
try {
  admin = require('firebase-admin');
} catch {
  console.error('الحزمة firebase-admin غير مثبّتة. شغّل أولاً:\n  npm install --no-save firebase-admin');
  console.error('أو رقِّ الحساب يدوياً من Firebase Console ← Firestore ← users ← غيّر الحقل role إلى admin.');
  process.exit(1);
}

const credential = key
  ? admin.credential.cert(JSON.parse(readFileSync(path.resolve(root, key), 'utf8')))
  : admin.credential.applicationDefault();

admin.initializeApp({ credential, projectId: project || undefined });

try {
  const auth = admin.auth();
  const user = target.includes('@') ? await auth.getUserByEmail(target) : await auth.getUser(target);

  await auth.setCustomUserClaims(user.uid, { admin: true });

  const db = admin.firestore();
  const userRef = db.doc(`users/${user.uid}`);
  const snap = await userRef.get();
  if (!snap.exists) {
    console.warn('⚠ ملف المستخدم غير موجود في Firestore. سجّل الحساب من المنصة أولاً ثم أعد تشغيل الأمر.');
  } else {
    await userRef.set({ role: 'admin', updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
  }

  console.log(`✔ تم ترقية ${user.email ?? user.uid} إلى أدمن.`);
  console.log('  اطلب من المستخدم تسجيل الخروج ثم الدخول مرة أخرى لتطبيق الصلاحيات.');
} catch (error) {
  console.error('✖ فشل التنفيذ:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await admin.app().delete().catch(() => undefined);
}
