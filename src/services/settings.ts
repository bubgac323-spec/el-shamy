import { backend } from '@/lib/backend';
import { cachedFetch, invalidateCache } from '@/lib/cache';
import { DEFAULT_SETTINGS } from '@/lib/defaults';
import type { SiteSettings } from '@/types/models';

const { db } = backend;

const SETTINGS_KEY = 'settings';
const SETTINGS_TTL = 30 * 60 * 1000;

/** إعدادات المنصة (متاحة للجميع، يعدّلها الأدمن فقط) */
export async function getSiteSettings(): Promise<SiteSettings> {
  return cachedFetch<SiteSettings>(SETTINGS_KEY, SETTINGS_TTL, async () => {
    const snap = await db.getDoc<SiteSettings>(db.doc('settings/site'));
    const stored = snap.data();
    if (!stored) return { ...DEFAULT_SETTINGS };
    return {
      ...DEFAULT_SETTINGS,
      ...stored,
      stats: { ...DEFAULT_SETTINGS.stats, ...(stored.stats ?? {}) },
      testimonials: stored.testimonials?.length ? stored.testimonials : DEFAULT_SETTINGS.testimonials,
      faqs: stored.faqs?.length ? stored.faqs : DEFAULT_SETTINGS.faqs,
    };
  });
}

export async function updateSiteSettings(patch: Partial<SiteSettings>): Promise<void> {
  await db.setDoc(db.doc('settings/site'), { ...patch, updatedAt: db.serverTimestamp() }, { merge: true });
  invalidateCache(SETTINGS_KEY);
}
