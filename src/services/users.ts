import { backend } from '@/lib/backend';
import { getDeviceId, getDeviceLabel } from '@/lib/device';
import { normalizeArabic, normalizePhone } from '@/lib/utils';
import { generateVerificationCode } from '@/lib/phone-verification';
import type { AppUser, Grade } from '@/types/models';
import type { Unsubscribe } from '@/lib/db/types';


/** خطأ صلاحيات من Firestore (القواعد ما سمحتش بالقراءة/الكتابة) */
function isPermissionDenied(error: unknown): boolean {
  const code = (error as { code?: unknown })?.code;
  return typeof code === 'string' && (code === 'permission-denied' || code === 'firestore/permission-denied');
}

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
  // الرقم لحساب واحد: بنحجزه قبل ما نكتب الملف، ولو محجوز لحساب تاني بنوقف هنا
  await claimPhone(uid, input.phone);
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

/** هل أكمل المستخدم بياناته الأساسية (الهواتف والصف والمحافظة)؟ */
export function isProfileComplete(
  user: Pick<AppUser, 'phone' | 'parentPhone' | 'grade' | 'governorate'>,
): boolean {
  return Boolean(user.phone?.trim() && user.parentPhone?.trim() && user.governorate?.trim() && user.grade);
}

/** اسم مبدئي مقبول من اسم العرض في Firebase Auth أو من البريد الإلكتروني */
export function deriveProfileName(displayName: string | null | undefined, email: string | null | undefined): string {
  const display = (displayName ?? '').trim().replace(/\s+/g, ' ');
  if (display.length >= 2) return display.slice(0, 80);
  const local = (email ?? '').split('@')[0] ?? '';
  const cleaned = local.replace(/[._\-+]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (cleaned.length >= 2) return cleaned.slice(0, 80);
  return 'طالب جديد';
}

export interface AuthProfileSeed {
  uid: string;
  email: string | null;
  displayName: string | null;
}

/**
 * ينشئ مستند `users/{uid}` إذا لم يكن موجوداً — للحسابات التي أُنشئت مباشرة في Firebase Authentication
 * (أو حُذف مستندها) فلا يستطيع الموقع تحميل ملفها.
 * قراءة مباشرة للمستند داخل معاملة (بدون أي استعلام) فلا يحتاج فهرساً، والدور دائماً "طالب".
 */
export async function ensureUserProfile(seed: AuthProfileSeed): Promise<'created' | 'exists'> {
  const ref = db.doc(`users/${seed.uid}`);
  return db.runTransaction(async (tx): Promise<'created' | 'exists'> => {
    const snap = await tx.get(ref);
    if (snap.exists) return 'exists';
    const name = deriveProfileName(seed.displayName, seed.email);
    const now = db.serverTimestamp();
    tx.set(ref, {
      uid: seed.uid,
      name,
      nameLower: normalizeArabic(name),
      email: (seed.email ?? '').trim().toLowerCase(),
      phone: '',
      parentPhone: '',
      grade: null,
      governorate: '',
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
    return 'created';
  });
}

/**
 * أول تسجيل دخول: يربط هذا الجهاز بالحساب. مسموح مرة واحدة فقط (المستند بلا جهاز،
 * أو بعد إعادة تعيين الجهاز من الأدمن) — وبعد ذلك تغيير الجهاز من لوحة الأدمن فقط.
 */
export async function claimDevice(uid: string): Promise<void> {
  await db.updateDoc(db.doc(`users/${uid}`), {
    deviceId: getDeviceId(),
    deviceLabel: getDeviceLabel(),
    deviceUpdatedAt: db.serverTimestamp(),
    updatedAt: db.serverTimestamp(),
  });
}

/**
 * هل نحتاج ربط هذا الجهاز بالحساب؟
 * نعم فقط عندما لا يكون للمستند جهاز مسجّل (أول دخول) أو أعاده الأدمن للصفر.
 * مستند مسجَّل بجهاز مختلف يعني الدخول من جهاز آخر (أو مستند قديم قبل تفعيل القفل) — لا نلمسه.
 */
export function needsDeviceClaim(user: Pick<AppUser, 'deviceId'>): boolean {
  return !user.deviceId || !user.deviceId.trim();
}

export async function updateUserProfile(uid: string, input: ProfileInput): Promise<void> {
  const before = await getUser(uid).catch(() => null);
  const previousPhone = before?.phone ?? '';
  await claimPhone(uid, input.phone);
  await db.updateDoc(db.doc(`users/${uid}`), {
    name: input.name.trim(),
    nameLower: normalizeArabic(input.name),
    phone: normalizePhone(input.phone),
    parentPhone: normalizePhone(input.parentPhone),
    grade: input.grade,
    governorate: input.governorate,
    updatedAt: db.serverTimestamp(),
  });
  if (previousPhone && normalizePhone(previousPhone) !== normalizePhone(input.phone)) {
    await releasePhone(previousPhone, uid);
  }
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

/** الرقم محجوز لحساب تاني */
export class PhoneTakenError extends Error {
  constructor() {
    super('الرقم ده مستخدم بالفعل في حساب تاني على المنصة.');
    this.name = 'PhoneTakenError';
  }
}

/**
 * حجز الرقم لحساب واحد فقط.
 * مستند phones/{الرقم} هو الحجز نفسه، والحجز داخل معاملة: القراءة والكتابة مع بعض،
 * فلو حسابين حاولوا نفس الرقم في نفس اللحظة واحد بس بينجح والتاني بياخد PhoneTakenError.
 */
export async function claimPhone(uid: string, phone: string): Promise<void> {
  const normalized = normalizePhone(phone);
  if (!normalized) return;
  const ref = db.doc(`phones/${normalized}`);
  try {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get<{ uid?: string }>(ref);
      const owner = snap.data()?.uid;
      if (owner && owner !== uid) throw new PhoneTakenError();
      if (!owner) tx.set(ref, { uid, phone: normalized, createdAt: db.serverTimestamp() });
    });
  } catch (error) {
    if (error instanceof PhoneTakenError) throw error;
    // قواعد الحجز لسه ما اتنشرتش على المشروع: بنكمل عادي بدل ما نمنع التسجيل،
    // والحجز بيتفعّل تلقائياً أول ما القواعد تتنشر.
    if (isPermissionDenied(error)) return;
    throw error;
  }
}

/** تحرير الرقم القديم لما الطالب يغيّر رقمه */
export async function releasePhone(phone: string, uid: string): Promise<void> {
  const normalized = normalizePhone(phone);
  if (!normalized) return;
  const ref = db.doc(`phones/${normalized}`);
  const snap = await db.getDoc<{ uid?: string }>(ref).catch(() => null);
  if (snap?.data()?.uid === uid) await db.deleteDoc(ref).catch(() => undefined);
}

/** كود تأكيد الرقم — يتعمل مرة ويفضل مع الحساب */
export async function ensureVerificationCode(uid: string, current?: string): Promise<string> {
  if (current) return current;
  const code = generateVerificationCode();
  await db.updateDoc(db.doc(`users/${uid}`), { verificationCode: code });
  return code;
}

/** الأدمن بس: تأكيد أو رفض رقم الطالب */
export async function setPhoneVerification(
  uid: string,
  status: 'verified' | 'rejected',
  adminUid: string,
): Promise<void> {
  await db.updateDoc(db.doc(`users/${uid}`), {
    phoneStatus: status,
    phoneVerifiedAt: db.serverTimestamp(),
    phoneVerifiedBy: adminUid,
    updatedAt: db.serverTimestamp(),
  });
}
