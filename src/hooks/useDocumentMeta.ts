import { useEffect } from 'react';
import { PLATFORM_NAME } from '@/lib/constants';

/**
 * صورة المشاركة لازم تكون رابط مطلق: واتساب وفيسبوك ما بيقدروش يحلّوا المسار
 * النسبي «/images/og-cover.jpg» فيطلع اللينك من غير صورة. نفس ملف og-cover.jpg
 * الموجود في public/images (1200×630).
 */
const SHARE_ORIGIN = 'https://el-shamy-xi.vercel.app';
const DEFAULT_IMAGE = `${SHARE_ORIGIN}/images/og-cover.jpg`;

/** أي صورة مشاركة مسارها نسبي تتحوّل لرابط مطلق على أصل الموقع الحالي */
function absoluteShareImage(image: string): string {
  if (/^https?:\/\//i.test(image)) return image;
  const origin = typeof window === 'undefined' ? SHARE_ORIGIN : window.location.origin;
  return `${origin}${image.startsWith('/') ? image : `/${image}`}`;
}

interface DocumentMeta {
  title: string;
  description: string;
  image?: string;
  /** صفحات لوحة التحكم والحسابات لا تُفهرس */
  noIndex?: boolean;
}

function setMeta(attr: 'name' | 'property', key: string, content: string): void {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attr, key);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

/** يضبط العنوان والوصف ووسوم المشاركة لكل صفحة (SEO) */
export function useDocumentMeta({ title, description, image, noIndex }: DocumentMeta): void {
  useEffect(() => {
    const previousTitle = document.title;
    const fullTitle = title.includes(PLATFORM_NAME) ? title : `${title} | ${PLATFORM_NAME}`;
    const shareImage = absoluteShareImage(image ?? DEFAULT_IMAGE);

    document.title = fullTitle;
    setMeta('name', 'description', description);
    setMeta('name', 'robots', noIndex ? 'noindex, nofollow' : 'index, follow');
    setMeta('property', 'og:title', fullTitle);
    setMeta('property', 'og:description', description);
    setMeta('property', 'og:image', shareImage);
    setMeta('property', 'og:type', 'website');
    setMeta('property', 'og:locale', 'ar_EG');
    setMeta('name', 'twitter:card', 'summary_large_image');
    setMeta('name', 'twitter:title', fullTitle);
    setMeta('name', 'twitter:description', description);
    setMeta('name', 'twitter:image', shareImage);

    return () => {
      document.title = previousTitle;
    };
  }, [title, description, image, noIndex]);
}
