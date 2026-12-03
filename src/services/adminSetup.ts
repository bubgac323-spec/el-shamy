import { backend } from '@/lib/backend';
import { cachedFetch, invalidateCache } from '@/lib/cache';
import { ADMIN_BOOTSTRAP_DOMAINS } from '@/lib/constants';

const { db } = backend;

const CLAIM_KEY = 'admin-claim';
const CLAIM_TTL = 60 * 1000;

export interface AdminClaim {
  /** هل تم حجز حساب المشرف الأول؟ */
  claimed: boolean;
  /** معرّف الحساب الذي حجز المشرف الأول */
  uid: string | null;
}

/**
 * حالة حجز حساب المشرف الأول — مستند عام `settings/admin` لا يحتوي إلا على علامة ومعرّف حساب.
 * تُقرأ بدون تسجيل دخول حتى تظهر رسالة «إعداد المشرف» في صفحات الدخول والتسجيل.
 */
export async function getAdminClaim(): Promise<AdminClaim> {
  return cachedFetch<AdminClaim>(CLAIM_KEY, CLAIM_TTL, async () => {
    const snap = await db.getDoc<{ claimed?: boolean; uid?: string }>(db.doc('settings/admin'));
    const data = snap.data();
    return { claimed: data?.claimed === true, uid: data?.uid ?? null };
  });
}

export function invalidateAdminClaim(): void {
  invalidateCache(CLAIM_KEY);
}

/** هل يُسمح لهذا البريد بتفعيل حساب المشرف الأول؟ (اختياري: نطاقات محددة في constants) */
export function isBootstrapEmailAllowed(email: string | null | undefined): boolean {
  if (ADMIN_BOOTSTRAP_DOMAINS.length === 0) return true;
  const domain = (email ?? '').trim().toLowerCase().split('@')[1] ?? '';
  return ADMIN_BOOTSTRAP_DOMAINS.some((item) => item.trim().toLowerCase() === domain);
}

function normalizeEmail(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

/**
 * هل بريد هذا الحساب مُدرج في قائمة المشرفين `settings/adminEmails` (الحقل `emails`)؟
 * قواعد Firestore تسمح بقراءة هذا المستند لمن بريده مُدرج فيه فقط، وترفض الترقية لغيره.
 */
export async function isEmailListedAsAdmin(email: string | null | undefined): Promise<boolean> {
  const target = normalizeEmail(email);
  if (!target) return false;
  try {
    const snap = await db.getDoc<{ emails?: unknown }>(db.doc('settings/adminEmails'));
    const list = snap.data()?.emails;
    return Array.isArray(list) && list.some((item) => normalizeEmail(String(item)) === target);
  } catch {
    // غير مسموح بالقراءة (أو المستند غير موجود) = غير مُدرج
    return false;
  }
}

/** يرفع دور الحساب الحالي إلى مشرف — مسموح في القواعد فقط لمن بريده في settings/adminEmails */
export async function promoteSelfToAdmin(uid: string): Promise<void> {
  await db.updateDoc(db.doc(`users/${uid}`), { role: 'admin' });
  invalidateAdminClaim();
}

/**
 * يثبّت حجز المشرف لحساب هو مشرف بالفعل (مشروع قديم رُقّي حسابه يدوياً من الكونسول).
 * يُستدعى عند دخول المشرف حتى تُغلق صفحة /setup ولا يسبقها إليها حساب آخر.
 */
export async function ensureAdminClaim(uid: string): Promise<void> {
  const current = await getAdminClaim();
  if (current.claimed) return;
  try {
    await db.setDoc(db.doc('settings/admin'), { claimed: true, uid, claimedAt: db.serverTimestamp() });
  } catch {
    // الحجز موجود بالفعل باسم حساب آخر — لا إجراء
  } finally {
    invalidateAdminClaim();
  }
}

/**
 * يفعّل حساب المشرف الأول — بدون أي خطوة يدوية في Firebase:
 *  1) ينشئ مستند `settings/admin` (مسموح لمستخدم مسجّل الدخول فقط إذا لم يكن موجوداً — القاعدة تمنع أي تعديل بعده).
 *  2) يرفع دور الحساب نفسه إلى `admin`.
 * إذا كان الحجز موجوداً باسم هذا المستخدم (خطوة 1 نجحت سابقاً) يكمل الخطوة 2 فقط.
 */
export async function claimFirstAdmin(uid: string): Promise<void> {
  const current = await getAdminClaim();
  if (current.claimed && current.uid !== uid) {
    throw new Error('تم إعداد حساب المشرف بالفعل. سجّل الدخول بحساب المشرف.');
  }
  if (!current.claimed) {
    try {
      await db.setDoc(db.doc('settings/admin'), { claimed: true, uid, claimedAt: db.serverTimestamp() });
    } catch (error) {
      invalidateAdminClaim();
      // سبقه حساب آخر (أو تعذّر الاتصال) — نتحقق من الحالة الفعلية ثم نعيد رسالة واضحة
      const fresh = await getAdminClaim().catch(() => null);
      if (fresh?.claimed && fresh.uid !== uid) {
        throw new Error('تم إعداد حساب المشرف بالفعل من حساب آخر. سجّل الدخول بحساب المشرف.');
      }
      throw error;
    }
    invalidateAdminClaim();
  }
  await db.updateDoc(db.doc(`users/${uid}`), { role: 'admin' });
  invalidateAdminClaim();
}
