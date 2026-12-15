import { Camera, Globe, MessageCircle, Music2, Phone, Send, Tv } from 'lucide-react';
import { normalizeWhatsapp } from '@/lib/utils';
import type { SiteSettings } from '@/types/models';

export type ContactItem = {
  key: string;
  label: string;
  icon: typeof Phone;
  /** رابط جاهز، أو سلسلة فاضية لما الإعداد فاضي */
  href: string;
  external: boolean;
};

/** رابط واتساب من الرقم المحفوظ في الإعدادات (رقم محلي أو دولي) */
function whatsappHref(value: string): string {
  const digits = normalizeWhatsapp(value);
  return digits ? `https://wa.me/${digits}` : '';
}

/**
 * الأيقونات الخمسة الأساسية: بتظهر دايماً، وبتشتغل بس لما الإعداد يتكتب.
 * لو الإعداد فاضي بترجع href فاضي، واللي بيعرضها بيحوّلها لعنصر مش لينك.
 */
export function contactItems(settings?: SiteSettings | null): ContactItem[] {
  const phone = settings?.phone?.trim() ?? '';
  const whatsapp = settings?.whatsapp?.trim() ?? '';
  return [
    { key: 'facebook', label: 'فيسبوك', icon: Globe, href: settings?.facebook?.trim() || '', external: true },
    { key: 'instagram', label: 'إنستجرام', icon: Camera, href: settings?.instagram?.trim() || '', external: true },
    { key: 'tiktok', label: 'تيك توك', icon: Music2, href: settings?.tiktok?.trim() || '', external: true },
    { key: 'whatsapp', label: 'واتساب', icon: MessageCircle, href: whatsapp ? whatsappHref(whatsapp) : '', external: true },
    { key: 'phone', label: 'اتصل بنا', icon: Phone, href: phone ? `tel:${phone}` : '', external: false },
  ];
}

/** أيقونات إضافية بتظهر بس لو المستر كتبها (يوتيوب وتليجرام) */
export function extraItems(settings?: SiteSettings | null): ContactItem[] {
  const list: ContactItem[] = [];
  if (settings?.youtube?.trim()) list.push({ key: 'youtube', label: 'يوتيوب', icon: Tv, href: settings.youtube.trim(), external: true });
  if (settings?.telegram?.trim()) list.push({ key: 'telegram', label: 'تليجرام', icon: Send, href: settings.telegram.trim(), external: true });
  return list;
}
