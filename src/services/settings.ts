import { backend } from '@/lib/backend';
import { cachedFetch, invalidateCache } from '@/lib/cache';
import { DEFAULT_PAYMENT_SETTINGS, DEFAULT_SETTINGS, migrateLegacyPaymentSettings, migrateLegacySettings } from '@/lib/defaults';
import { assertDocumentSize } from '@/lib/utils';
import type { PaymentSettings, SiteSettings } from '@/types/models';

const { db } = backend;

// مفتاح جديد حتى لا تُقرأ إعدادات مخزّنة قديمة (أرقام وهمية أو صورة المستر المولّدة) بعد تحديث الموقع
const SETTINGS_KEY = 'settings:v3';
const SETTINGS_TTL = 30 * 60 * 1000;

/** إعدادات المنصة (متاحة للجميع، يعدّلها الأدمن فقط) */
export async function getSiteSettings(): Promise<SiteSettings> {
  return cachedFetch<SiteSettings>(SETTINGS_KEY, SETTINGS_TTL, async () => {
    const snap = await db.getDoc<SiteSettings>(db.doc('settings/site'));
    const stored = snap.data();
    if (!stored) return { ...DEFAULT_SETTINGS };
    return migrateLegacySettings({
      ...DEFAULT_SETTINGS,
      ...stored,
      stats: { ...DEFAULT_SETTINGS.stats, ...(stored.stats ?? {}) },
      testimonials: stored.testimonials ?? DEFAULT_SETTINGS.testimonials,
      faqs: stored.faqs?.length ? stored.faqs : DEFAULT_SETTINGS.faqs,
    });
  });
}

export async function updateSiteSettings(patch: Partial<SiteSettings>): Promise<void> {
  const next = { ...patch, updatedAt: db.serverTimestamp() };
  // صورة المستر تُحفظ كـ base64 داخل نفس المستند — نتحقق من الحجم النهائي قبل الكتابة (حد Firestore 1 ميجابايت)
  const current = await db.getDoc<SiteSettings>(db.doc('settings/site'));
  assertDocumentSize({ ...(current.data() ?? {}), ...next }, 'إعدادات المنصة');
  await db.setDoc(db.doc('settings/site'), next, { merge: true });
  invalidateCache(SETTINGS_KEY);
}

const PAYMENT_KEY = 'payment-settings';

/** بيانات الدفع (للمستخدمين المسجّلين فقط، يعدّلها الأدمن) */
export async function getPaymentSettings(): Promise<PaymentSettings> {
  return cachedFetch<PaymentSettings>(PAYMENT_KEY, SETTINGS_TTL, async () => {
    const snap = await db.getDoc<PaymentSettings>(db.doc('settings/payment'));
    const stored = snap.data();
    if (!stored) return { ...DEFAULT_PAYMENT_SETTINGS };
    return migrateLegacyPaymentSettings({ ...DEFAULT_PAYMENT_SETTINGS, ...stored });
  });
}

export async function updatePaymentSettings(patch: Partial<PaymentSettings>): Promise<void> {
  await db.setDoc(db.doc('settings/payment'), { ...patch, updatedAt: db.serverTimestamp() }, { merge: true });
  invalidateCache(PAYMENT_KEY);
}
