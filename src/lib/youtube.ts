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
  getVideoLoadedFraction(): number;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  setVolume(volume: number): void;
  getVolume(): number;
  setPlaybackRate(rate: number): void;
  getPlaybackRate(): number;
  getAvailablePlaybackRates(): number[];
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

/**
 * إعدادات المشغل الثابتة حسب المواصفات:
 * كل عناصر التحكم مخفية (controls=0) لأن المنصة تستخدم أزرارها الخاصة،
 * واختصارات يوتيوب معطّلة (disablekb=1)، وبلا اقتراحات (rel=0) وبلا شعارات (modestbranding=1).
 */
export const YOUTUBE_HOST = HOST;
export const YOUTUBE_PLAYER_VARS: Record<string, string | number | undefined> = {
  autoplay: 0,
  controls: 0,
  rel: 0,
  modestbranding: 1,
  playsinline: 1,
  iv_load_policy: 3,
  fs: 0,
  enablejsapi: 1,
  disablekb: 1,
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

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);
const PATH_MARKERS = new Set(['embed', 'shorts', 'live', 'v', 'e']);

function validId(value: string | null | undefined): string | null {
  return value && VIDEO_ID.test(value) ? value : null;
}

/**
 * يستخرج معرّف الفيديو (11 حرفاً) من أي رابط يوتيوب أو المعرّف مباشرة:
 * watch?v=…، youtu.be/…، embed/…، shorts/…، live/…، وروابط بدون بروتوكول، وكود تضمين iframe.
 */
export function extractYouTubeId(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  if (VIDEO_ID.test(value)) return value;

  // كود تضمين كامل: <iframe src="https://www.youtube.com/embed/ID" …>
  const embedMatch = value.match(/youtube(?:-nocookie)?\.com\/embed\/([A-Za-z0-9_-]{11})/);
  if (embedMatch) return embedMatch[1];

  // رابط بدون بروتوكول: youtube.com/watch?v=… أو youtu.be/…
  const candidate = /^(https?:)?\/\//i.test(value) ? value : `https://${value}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    return validId(url.pathname.split('/').filter(Boolean)[0]);
  }
  if (!YOUTUBE_HOSTS.has(host)) return null;

  const fromQuery = validId(url.searchParams.get('v'));
  if (fromQuery) return fromQuery;

  const parts = url.pathname.split('/').filter(Boolean);
  const marker = parts.findIndex((part) => PATH_MARKERS.has(part));
  if (marker >= 0) return validId(parts[marker + 1]);

  // روابط مشاركة قديمة: /attribution_link?a=…&u=%2Fwatch%3Fv%3DID
  const nested = url.searchParams.get('u');
  if (nested) return extractYouTubeId(`https://www.youtube.com${nested.startsWith('/') ? '' : '/'}${nested}`);

  return null;
}

export function youtubeThumbnail(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}
