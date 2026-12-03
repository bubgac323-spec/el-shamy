import { backend } from '@/lib/backend';
import { getDeviceId, getDeviceLabel } from '@/lib/device';
import { normalizeArabic, normalizePhone } from '@/lib/utils';
import type { AppUser, Grade } from '@/types/models';
import type { Unsubscribe } from '@/lib/db/types';

const { db } = backend;

export interface ProfileInput {
  name: string;
  phone: string;
  parentPhone: string;
  grade: Grade;
  governorate: string;
}

/**
 * إنشاء ملف الطالب بعد التسجيل. الدور دائماً "طالب".
 * حساب المشرف الأول يُفعَّل من داخل الموقع (صفحة /setup) ثم من لوحة الأدمن ← الإعدادات.
 */
export async function createUserProfile(uid: string, email: string, input: ProfileInput): Promise<void> {
  const now = db.serverTimestamp();
  await db.setDoc(db.doc(`users/${uid}`), {
    uid,
    name: input.name.trim(),
    nameLower: normalizeArabic(input.name),
    email: email.trim().toLowerCase(),
    phone: normalizePhone(input.phone),
    parentPhone: normalizePhone(input.parentPhone),
    grade: input.grade,
    governorate: input.governorate,
    role: 'student',
    blocked: false,
    deviceId: getDeviceId(),
    deviceLabel: getDeviceLabel(),
    deviceUpdatedAt: now,
    deviceResetAt: null,
    points: 0,
    examPoints: 0,
    attendancePoints: 0,
    createdAt: now,
    updatedAt: now,
  });
}

/** يسجّل هذا الجهاز كجهاز وحيد للحساب (يُخرج أي جهاز آخر) */
export async function claimDevice(uid: string): Promise<void> {
  await db.updateDoc(db.doc(`users/${uid}`), {
    deviceId: getDeviceId(),
    deviceLabel: getDeviceLabel(),
    deviceUpdatedAt: db.serverTimestamp(),
    updatedAt: db.serverTimestamp(),
  });
}

export async function updateUserProfile(uid: string, input: ProfileInput): Promise<void> {
  await db.updateDoc(db.doc(`users/${uid}`), {
    name: input.name.trim(),
    nameLower: normalizeArabic(input.name),
    phone: normalizePhone(input.phone),
    parentPhone: normalizePhone(input.parentPhone),
    grade: input.grade,
    governorate: input.governorate,
    updatedAt: db.serverTimestamp(),
  });
}

export async function getUser(uid: string): Promise<AppUser | null> {
  const snap = await db.getDoc<AppUser>(db.doc(`users/${uid}`));
  return snap.data() ?? null;
}

/** مستمع على مستند واحد فقط (الجهاز، الحظر) — مسموح لأنه ليس مجموعة كبيرة */
export function subscribeUser(
  uid: string,
  next: (user: AppUser | null) => void,
  error?: (error: Error) => void,
): Unsubscribe {
  return db.onSnapshot<AppUser>(
    db.doc(`users/${uid}`),
    (snap) => {
      const data = 'exists' in snap ? snap.data() : undefined;
      next(data ?? null);
    },
    error,
  );
}
