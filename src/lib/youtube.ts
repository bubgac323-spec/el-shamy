/**
 * واجهة مختصرة لـ YouTube IFrame Player API — بدون الحاجة لحزمة أنواع خارجية.
 * يُحمَّل السكربت مرة واحدة فقط ويُستخدم النطاق youtube-nocookie.com.
 */

export interface YTPlayerInstance {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  destroy(): void;
}

export interface YTPlayerOptions {
  width?: string | number;
  height?: string | number;
  videoId: string;
  host?: string;
  playerVars?: Record<string, string | number | undefined>;
  events?: {
    onReady?: (event: { target: YTPlayerInstance }) => void;
    onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
    onError?: (event: { data: number; target: YTPlayerInstance }) => void;
  };
}

export interface YTNamespace {
  Player: new (element: HTMLElement | string, options: YTPlayerOptions) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const API_SRC = 'https://www.youtube.com/iframe_api';
const HOST = 'https://www.youtube-nocookie.com';
let apiPromise: Promise<YTNamespace> | null = null;

export function loadYouTubeApi(): Promise<YTNamespace> {
  if (apiPromise) return apiPromise;

  apiPromise = new Promise<YTNamespace>((resolve, reject) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      reject(new Error('المشغل يعمل داخل المتصفح فقط.'));
      return;
    }
    if (window.YT?.Player) {
      resolve(window.YT);
      return;
    }

    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('تعذّر تحميل مشغل الفيديو. تحقق من اتصالك بالإنترنت ثم أعد المحاولة.'));
    }, 25_000);

    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (settled) return;
      if (window.YT?.Player) {
        settled = true;
        clearTimeout(timeout);
        resolve(window.YT);
      }
    };

    if (!document.querySelector(`script[src="${API_SRC}"]`)) {
      const tag = document.createElement('script');
      tag.src = API_SRC;
      tag.async = true;
      tag.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        reject(new Error('تعذّر تحميل مشغل الفيديو. تحقق من اتصالك بالإنترنت ثم أعد المحاولة.'));
      };
      document.head.appendChild(tag);
    }
  });

  apiPromise.catch(() => {
    apiPromise = null; // يسمح بإعادة المحاولة عند الفشل
  });
  return apiPromise;
}

/** إعدادات المشغل الثابتة حسب المواصفات */
export const YOUTUBE_HOST = HOST;
export const YOUTUBE_PLAYER_VARS: Record<string, string | number | undefined> = {
  autoplay: 0,
  controls: 1,
  rel: 0,
  modestbranding: 1,
  playsinline: 1,
  iv_load_policy: 3,
  fs: 1,
  enablejsapi: 1,
  disablekb: 0,
};

export function youtubeErrorMessage(code: number): string {
  switch (code) {
    case 2:
      return 'معرّف الفيديو غير صحيح. تواصل مع إدارة المنصة.';
    case 5:
      return 'تعذّر تشغيل الفيديو على هذا المتصفح. جرّب متصفحاً آخر.';
    case 100:
      return 'الفيديو غير موجود أو تم حذفه.';
    case 101:
    case 150:
      return 'الفيديو لا يسمح بالتضمين خارج يوتيوب. راجع إعدادات الفيديو (Allow embedding).';
    case 153:
      return 'تعذّر التحقق من مصدر التشغيل. أعد تحميل الصفحة وحاول مرة أخرى.';
    default:
      return 'حدث خطأ أثناء تشغيل الفيديو. أعد تحميل الصفحة وحاول مرة أخرى.';
  }
}

/** يستخرج معرّف الفيديو من رابط يوتيوب أو المعرّف مباشرة */
export function extractYouTubeId(input: string): string | null {
  const value = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(value)) return value;

  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = url.pathname.slice(1).split('/')[0];
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const v = url.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      const parts = url.pathname.split('/').filter(Boolean);
      const marker = parts.findIndex((part) => part === 'embed' || part === 'shorts' || part === 'live');
      if (marker >= 0 && parts[marker + 1] && /^[A-Za-z0-9_-]{11}$/.test(parts[marker + 1])) {
        return parts[marker + 1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function youtubeThumbnail(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}
