/* eslint-disable @typescript-eslint/no-explicit-any */
import { lazy, type ComponentType } from 'react';

/**
 * نفس lazy بتاعة React، بس لو الجزء (chunk) اللي بيتحمّل مش موجود أو رجع ناقص
 * — وده بيحصل على حدود النشر لما المتصفح يكون شايل نسخة قديمة —
 * بنعمل ريفريش كامل مرة واحدة بدل ما الصفحة تفضل على شاشة التحميل.
 */
const RETRY_KEY = 'app:lazy-retry-at';

export function lazyRoute(factory: () => Promise<{ default: ComponentType<any> }>) {
  return lazy(async () => {
    try {
      const mod = await factory();
      if (!mod || typeof mod.default === 'undefined') throw new Error('module-missing-default');
      return mod;
    } catch (error) {
      const last = Number(sessionStorage.getItem(RETRY_KEY) ?? 0);
      if (Date.now() - last > 10_000) {
        sessionStorage.setItem(RETRY_KEY, String(Date.now()));
        window.location.reload();
      }
      throw error;
    }
  });
}
