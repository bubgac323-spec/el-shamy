import { getSiteSettings } from '@/services/settings';
import { useAsync } from './useAsync';
import type { SiteSettings } from '@/types/models';

/** إعدادات المنصة مع كاش 30 دقيقة */
export function useSiteSettings() {
  return useAsync<SiteSettings>(getSiteSettings, []);
}
