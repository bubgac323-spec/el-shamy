import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  loadYouTubeApi,
  youtubeErrorMessage,
  youtubeThumbnail,
  YOUTUBE_HOST,
  YOUTUBE_PLAYER_VARS,
  type YTPlayerInstance,
} from '@/lib/youtube';
import { cn } from '@/lib/utils';
import { PLAYER_CONTROLS_HIDE_MS, PLAYER_SEEK_SECONDS, PLAYER_SPEEDS, PROGRESS_SAVE_INTERVAL_SECONDS, STORAGE_KEYS } from '@/lib/constants';
import { Watermark } from './Watermark';

export interface WatchProgressPayload {
  position: number;
  watchedSeconds: number;
  duration: number;
}

interface YouTubePlayerProps {
  videoId: string;
  /** عنوان المحاضرة — يُستخدم لوصف الفيديو في قارئات الشاشة */
  title?: string;
  /** نص العلامة المائية: اسم الطالب + رقم الهاتف */
  watermarkText: string;
  /** آخر موضع توقف عنده الطالب (بالثواني) */
  initialPosition?: number;
  /** إجمالي الثواني التي شاهدها الطالب سابقاً (حتى لا تضيع نسبة المشاهدة) */
  initialWatchedSeconds?: number;
  /** يُستدعى كل 10 ثوانٍ أثناء المشاهدة وعند الإيقاف المؤقت والانتهاء */
  onProgress?: (payload: WatchProgressPayload) => void;
  onReady?: (duration: number) => void;
  onEnded?: () => void;
  className?: string;
}

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const TICK_MS = 250;
const READY_TIMEOUT_MS = 20_000;
const SHORTCUT_HINT_MS = 8000;
/** الجودة العالية: نكبّر إطار يوتيوب ثم نصغّره بصرياً، فيختار يوتيوب مستوى صورة أعلى */
const HIGH_QUALITY_WIDTH = 1280;
const HIGH_QUALITY_HEIGHT = 720;

function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storeValue(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* الوضع الخاص في بعض المتصفحات يمنع التخزين — نتجاهله */
  }
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function formatClock(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${pad(minutes)}:${pad(secs)}`;
}

function readPreferences(): { volume: number; muted: boolean; speed: number; highQuality: boolean } {
  const storedVolume = readStored(STORAGE_KEYS.playerVolume);
  const parsedVolume = storedVolume === null ? Number.NaN : Number(storedVolume);
  const speed = Number(readStored(STORAGE_KEYS.playerSpeed));
  return {
    volume: Number.isFinite(parsedVolume) ? clampNumber(Math.round(parsedVolume), 0, 100) : 100,
    muted: readStored(STORAGE_KEYS.playerMuted) === '1',
    speed: PLAYER_SPEEDS.includes(speed) ? speed : 1,
    highQuality: readStored(STORAGE_KEYS.playerHighQuality) === '1',
  };
}

interface ControlButtonProps {
  label: string;
  onClick: () => void;
  /** يعيد التركيز إلى المشغل حتى تعمل اختصارات الكيبورد بعد النقر */
  onActivate?: () => void;
  /** للأزرار التي تعمل كمفتاح تشغيل/إطفاء */
  pressed?: boolean;
  className?: string;
  children: ReactNode;
}

function ControlButton({ label, onClick, onActivate, pressed, className, children }: ControlButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        onClick();
        onActivate?.();
      }}
      className={cn(
        'pointer-events-auto grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white transition hover:bg-white/15 sm:h-10 sm:w-10',
        className,
      )}
    >
      {children}
    </button>
  );
}

/** صورة مصغّرة للفيديو قبل بدء التشغيل — تُخفي واجهة يوتيوب تماماً */
function Poster({ videoId }: { videoId: string }) {
  const [src, setSrc] = useState(() => `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`);
  const [failed, setFailed] = useState(false);

  return (
    <div className="absolute inset-0 z-10 overflow-hidden bg-navy-950" aria-hidden>
      {!failed && (
        <img
          src={src}
          alt=""
          draggable={false}
          onError={() => {
            if (src.includes('maxresdefault')) setSrc(youtubeThumbnail(videoId));
            else setFailed(true);
          }}
          className="h-full w-full object-cover"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-navy-950 via-navy-950/50 to-navy-950/35" />
    </div>
  );
}

/**
 * مشغل فيديو مخصّص فوق YouTube IFrame Player API:
 *  - كل عناصر يوتيوب مخفية (controls=0) وطبقة شفافة كاملة تمنع أي نقرة أو كليك يمين يفتح يوتيوب
 *  - أزرار تحكم خاصة: تشغيل/إيقاف، ±10 ثوانٍ، شريط تقدم قابل للسحب، الصوت، السرعة، ملء الشاشة
 *  - اختصارات: مسافة = تشغيل، الأسهم = تقديم/تأخير، F = ملء الشاشة
 *  - شاشة تحميل Skeleton، زر تشغيل كبير، إخفاء تلقائي للأزرار بعد 3 ثوانٍ، ورسالة خطأ عربية واضحة
 */
export function YouTubePlayer({
  videoId,
  title,
  watermarkText,
  initialPosition = 0,
  initialWatchedSeconds = 0,
  onProgress,
  onReady,
  onEnded,
  className,
}: YouTubePlayerProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);

  const preferences = useMemo(readPreferences, []);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [seekPreview, setSeekPreview] = useState<number | null>(null);
  const [volume, setVolume] = useState(preferences.volume);
  const [muted, setMuted] = useState(preferences.muted);
  const [speed, setSpeed] = useState(preferences.speed);
  const [highQuality, setHighQuality] = useState(preferences.highQuality);
  const [speeds, setSpeeds] = useState<readonly number[]>(PLAYER_SPEEDS);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [hintVisible, setHintVisible] = useState(false);
  const [rotateTip, setRotateTip] = useState(false);
  const [resumeAt, setResumeAt] = useState<number | null>(null);

  const isFullscreen = nativeFullscreen || expanded;

  // قيم تُقرأ داخل المؤقتات ومستمعات الأحداث دون إعادة إنشائها
  const stateRef = useRef({
    current: 0,
    duration: 0,
    watched: Math.max(0, initialWatchedSeconds || 0),
    playing: false,
    started: false,
    lastTime: 0,
    lastWall: 0,
    tick: 0,
    rate: 1,
  });
  const callbacksRef = useRef({ onProgress, onReady, onEnded });
  callbacksRef.current = { onProgress, onReady, onEnded };
  const titleRef = useRef(title);
  titleRef.current = title;
  const initialRef = useRef({ initialPosition, initialWatchedSeconds });
  initialRef.current = { initialPosition, initialWatchedSeconds };
  const resumeRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const dragRef = useRef({ active: false, wasPlaying: false });

  const reportProgress = useCallback(() => {
    const snapshot = stateRef.current;
    if (!callbacksRef.current.onProgress || snapshot.duration <= 0) return;
    callbacksRef.current.onProgress({
      position: Math.min(Math.max(snapshot.current, 0), snapshot.duration),
      watchedSeconds: Math.round(snapshot.watched),
      duration: snapshot.duration,
    });
  }, []);

  const showControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
      setSpeedOpen(false);
    }, PLAYER_CONTROLS_HIDE_MS);
  }, []);

  /** نقرة على الفيديو: تُظهر الأزرار لو مخفية، وتخفيها لو ظاهرة — ولا تلمس التشغيل إطلاقاً */
  const toggleControls = useCallback(() => {
    if (controlsVisible) {
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
      setControlsVisible(false);
      setSpeedOpen(false);
      return;
    }
    showControls();
  }, [controlsVisible, showControls]);

  const focusPlayer = useCallback(() => {
    wrapperRef.current?.focus({ preventScroll: true });
  }, []);

  const applyVolume = useCallback((nextVolume: number, nextMuted: boolean) => {
    const safeVolume = clampNumber(Math.round(nextVolume), 0, 100);
    setVolume(safeVolume);
    setMuted(nextMuted);
    storeValue(STORAGE_KEYS.playerVolume, String(safeVolume));
    storeValue(STORAGE_KEYS.playerMuted, nextMuted ? '1' : '0');
    const player = playerRef.current;
    if (!player) return;
    try {
      player.setVolume(safeVolume);
      if (nextMuted) player.mute();
      else player.unMute();
    } catch {
      /* بعض المتصفحات لا تدعم الصوت قبل بدء التشغيل */
    }
  }, []);

  /**
   * التشغيل لا يقفز أبداً: زر التشغيل الكبير في المنتصف يشغّل من موضع المشغل الحالي فقط.
   * الاستئناف من آخر موضع صار قراراً صريحاً في زر «كمّل من …» بجواره.
   */
  const play = useCallback(
    (fromStart = false) => {
      const player = playerRef.current;
      if (!player) return;
      try {
        if (fromStart) {
          player.seekTo(0, true);
          stateRef.current.lastTime = 0;
          stateRef.current.current = 0;
          setCurrent(0);
        }
        player.playVideo();
      } catch {
        /* نتجاهل أخطاء المشغل العابرة */
      }
      stateRef.current.started = true;
      setStarted(true);
      setHintVisible(false);
      showControls();
    },
    [showControls],
  );

  /** استئناف صريح من آخر موضع محفوظ — يُطلب بضغطة مستقلة، لا يحدث تلقائياً */
  const resumeFromSaved = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    const at = resumeRef.current;
    try {
      if (at !== null && at > 0) {
        player.seekTo(at, true);
        stateRef.current.lastTime = at;
        stateRef.current.current = at;
        setCurrent(at);
      }
      player.playVideo();
    } catch {
      /* نتجاهل */
    }
    stateRef.current.started = true;
    setStarted(true);
    setHintVisible(false);
    showControls();
  }, [showControls]);

  const togglePlay = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    setSpeedOpen(false);
    // حالة يوتيوب نفسه هي المرجع: لو الحالة المحلية تأخرت لحظة، الزر كان يعمل play بدل pause
    let ytState: number | null = null;
    try {
      const read = (player as unknown as { getPlayerState?: () => number }).getPlayerState;
      if (typeof read === 'function') ytState = read.call(player);
    } catch {
      ytState = null;
    }
    const actuallyPlaying = ytState === 1 || (ytState === null && stateRef.current.playing);
    if (actuallyPlaying) {
      try {
        player.pauseVideo();
      } catch {
        /* نتجاهل */
      }
      // نعكس الحالة فوراً في الواجهة، ولا ننتظر حدث المشغل
      stateRef.current.playing = false;
      setPlaying(false);
      showControls();
    } else {
      play();
    }
  }, [play, showControls]);

  const seekTo = useCallback(
    (seconds: number) => {
      const snapshot = stateRef.current;
      const player = playerRef.current;
      if (!player || snapshot.duration <= 0) return;
      const target = clampNumber(seconds, 0, snapshot.duration);
      snapshot.current = target;
      snapshot.lastTime = target;
      setCurrent(target);
      if (!snapshot.started) {
        snapshot.started = true;
        setStarted(true);
        setHintVisible(false);
      }
      try {
        player.seekTo(target, true);
      } catch {
        /* نتجاهل */
      }
      showControls();
    },
    [showControls],
  );

  const seekBy = useCallback(
    (delta: number) => {
      seekTo(stateRef.current.current + delta);
    },
    [seekTo],
  );

  const toggleFullscreen = useCallback(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const doc = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void };
    const element = wrapper as HTMLDivElement & { webkitRequestFullscreen?: () => void };
    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        if (doc.exitFullscreen) void doc.exitFullscreen();
        else doc.webkitExitFullscreen?.();
        return;
      }
      if (expanded) {
        setExpanded(false);
        return;
      }
      if (wrapper.requestFullscreen) {
        const request = wrapper.requestFullscreen();
        if (request && typeof request.catch === 'function') {
          // المتصفح رفض ملء الشاشة (مثل iframe معزول) — نوسّع المشغل داخل الصفحة بدل ذلك
          request.catch(() => setExpanded(true));
        }
      } else if (element.webkitRequestFullscreen) {
        element.webkitRequestFullscreen();
      } else {
        // Safari على iPhone لا يدعم ملء الشاشة للعناصر: نوسّع المشغل داخل الصفحة
        setExpanded(true);
      }
    } catch {
      setExpanded(true);
    }
  }, [expanded]);

  const changeSpeed = useCallback(
    (rate: number) => {
      setSpeed(rate);
      setSpeedOpen(false);
      stateRef.current.rate = rate;
      storeValue(STORAGE_KEYS.playerSpeed, String(rate));
      try {
        playerRef.current?.setPlaybackRate(rate);
      } catch {
        /* سرعة غير مدعومة على هذا الفيديو */
      }
      showControls();
      focusPlayer();
    },
    [focusPlayer, showControls],
  );

  /* ───────────── تحميل الـ API وإنشاء المشغل ───────────── */
  useEffect(() => {
    let cancelled = false;
    let instance: YTPlayerInstance | null = null;
    let host: HTMLDivElement | null = null;
    let readyTimer: number | null = null;

    setReady(false);
    setError(null);
    setStarted(false);
    setPlaying(false);
    setBuffering(false);
    setResumeAt(null);
    setHintVisible(false);
    resumeRef.current = null;
    stateRef.current = {
      current: 0,
      duration: 0,
      watched: Math.max(0, initialRef.current.initialWatchedSeconds || 0),
      playing: false,
      started: false,
      lastTime: 0,
      lastWall: 0,
      tick: 0,
      rate: 1,
    };

    if (!VIDEO_ID_PATTERN.test(videoId)) {
      setError('رابط الفيديو غير صحيح. تواصل مع إدارة المنصة.');
      return;
    }

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !mountRef.current) return;
        host = document.createElement('div');
        mountRef.current.replaceChildren(host);
        readyTimer = window.setTimeout(() => {
          if (cancelled) return;
          setError('استغرق تحميل الفيديو وقتاً طويلاً. تحقق من اتصالك بالإنترنت ثم أعد تحميل الصفحة.');
          setReady(false);
        }, READY_TIMEOUT_MS);

        instance = new YT.Player(host, {
          width: '100%',
          height: '100%',
          videoId,
          host: YOUTUBE_HOST,
          playerVars: { ...YOUTUBE_PLAYER_VARS, origin: window.location.origin },
          events: {
            onReady: (event) => {
              if (cancelled) return;
              if (readyTimer !== null) window.clearTimeout(readyTimer);
              const player = event.target;
              playerRef.current = player;

              const loadedDuration = player.getDuration();
              const safeDuration = Number.isFinite(loadedDuration) && loadedDuration > 0 ? loadedDuration : 0;
              stateRef.current.duration = safeDuration;
              setDuration(safeDuration);

              const saved = clampNumber(initialRef.current.initialPosition || 0, 0, safeDuration || Number.MAX_SAFE_INTEGER);
              const canResume = saved > 5 && (safeDuration === 0 || saved < safeDuration - 5);
              resumeRef.current = canResume ? saved : null;
              setResumeAt(canResume ? saved : null);

              try {
                const settings = readPreferences();
                player.setVolume(settings.volume);
                if (settings.muted) player.mute();
                else player.unMute();

                const available = player.getAvailablePlaybackRates?.();
                const allowed = Array.isArray(available) && available.length > 0 ? PLAYER_SPEEDS.filter((rate) => available.includes(rate)) : [];
                const supported = allowed.length > 0 ? allowed : PLAYER_SPEEDS;
                const chosen = supported.includes(settings.speed) ? settings.speed : supported.includes(1) ? 1 : supported[Math.floor(supported.length / 2)];
                setSpeeds(supported);
                setSpeed(chosen);
                stateRef.current.rate = chosen;
                player.setPlaybackRate(chosen);
              } catch {
                /* نتجاهل إعدادات الصوت والسرعة غير المدعومة */
              }

              const iframe = mountRef.current?.querySelector('iframe');
              if (iframe) {
                iframe.tabIndex = -1;
                if (titleRef.current) iframe.title = titleRef.current;
              }

              setReady(true);
              setHintVisible(true);
              if (!document.activeElement || document.activeElement === document.body) {
                wrapperRef.current?.focus({ preventScroll: true });
              }
              callbacksRef.current.onReady?.(safeDuration);
            },
            onStateChange: (event) => {
              if (cancelled) return;
              const player = event.target;
              const isPlaying = event.data === YT.PlayerState.PLAYING;
              const isEnded = event.data === YT.PlayerState.ENDED;

              try {
                const loadedDuration = player.getDuration();
                if (Number.isFinite(loadedDuration) && loadedDuration > 0) {
                  stateRef.current.duration = loadedDuration;
                  setDuration(loadedDuration);
                }
                const time = player.getCurrentTime();
                if (Number.isFinite(time) && !dragRef.current.active) {
                  stateRef.current.current = time;
                  stateRef.current.lastTime = time;
                  setCurrent(time);
                }
              } catch {
                /* المشغل غير جاهز بعد */
              }

              stateRef.current.playing = isPlaying;
              setPlaying(isPlaying);
              setBuffering(event.data === YT.PlayerState.BUFFERING);
              if (isPlaying) {
                stateRef.current.started = true;
                stateRef.current.lastWall = performance.now();
                setStarted(true);
                setHintVisible(false);
                showControls();
              }
              if (event.data === YT.PlayerState.PAUSED) reportProgress();
              if (isEnded) {
                stateRef.current.current = stateRef.current.duration;
                setCurrent(stateRef.current.duration);
                if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
                setControlsVisible(true);
                setSpeedOpen(false);
                reportProgress();
                callbacksRef.current.onEnded?.();
              }
            },
            onError: (event) => {
              if (cancelled) return;
              if (readyTimer !== null) window.clearTimeout(readyTimer);
              stateRef.current.playing = false;
              setPlaying(false);
              setBuffering(false);
              setReady(false);
              setError(youtubeErrorMessage(event.data));
            },
          },
        });
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : 'تعذّر تحميل مشغل الفيديو.');
      });

    return () => {
      cancelled = true;
      if (readyTimer !== null) window.clearTimeout(readyTimer);
      playerRef.current = null;
      try {
        instance?.destroy();
      } catch {
        /* المشغل أُغلق بالفعل */
      }
      host?.remove();
    };
  }, [focusPlayer, reportProgress, showControls, videoId]);

  /* ───────────── مؤقت التحديث: الوقت + عدّاد المشاهدة ───────────── */
  useEffect(() => {
    if (!ready) return;
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      const snapshot = stateRef.current;
      if (!player) return;
      try {
        const now = performance.now();
        const elapsed = Math.min(5, Math.max(0, (now - snapshot.lastWall) / 1000));
        snapshot.lastWall = now;

        const time = player.getCurrentTime();
        if (Number.isFinite(time)) {
          // الثواني المشاهَدة تُحسب من زمن الفيديو نفسه (وليس زمن الساعة) حتى تعمل السرعات 0.5×–2× بشكل صحيح،
          // والقفزات الكبيرة (سحب شريط التقدم) لا تُحتسب مشاهدة.
          const delta = time - snapshot.lastTime;
          snapshot.lastTime = time;
          if (snapshot.playing && delta > 0 && delta <= elapsed * snapshot.rate * 2 + 0.75) {
            snapshot.watched = Math.min(snapshot.watched + delta, snapshot.duration > 0 ? snapshot.duration : Number.MAX_SAFE_INTEGER);
          }
          if (!dragRef.current.active) {
            snapshot.current = time;
            setCurrent(time);
          }
        }

        if (snapshot.playing) {
          snapshot.tick += TICK_MS;
          if (snapshot.tick >= PROGRESS_SAVE_INTERVAL_SECONDS * 1000) {
            snapshot.tick = 0;
            reportProgress();
          }
        }
      } catch {
        /* المشغل غير جاهز بعد */
      }
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [ready, reportProgress]);

  /* ───────────── إرسال آخر تقدم عند الخروج ───────────── */
  useEffect(() => {
    return () => {
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
      reportProgress();
    };
  }, [reportProgress]);

  /* ───────────── مراقبة ملء الشاشة ───────────── */
  useEffect(() => {
    const sync = () => {
      const wrapper = wrapperRef.current;
      const doc = document as Document & { webkitFullscreenElement?: Element };
      setNativeFullscreen(doc.fullscreenElement === wrapper || doc.webkitFullscreenElement === wrapper);
    };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);

  /* وضع التوسيع داخل الصفحة (بديل ملء الشاشة في المتصفحات التي لا تدعمه) */
  useEffect(() => {
    if (!expanded) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [expanded]);

  /* ───────────── اختصارات الكيبورد (Space / الأسهم / F) ───────────── */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const wrapper = wrapperRef.current;
      if (!wrapper || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      // حقول الإدخال خارج المشغل (بحث، نماذج) لا نتدخل فيها
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
      const inside = wrapper.contains(target);
      if (!isFullscreen && !inside) return;
      // زر أو شريط صوت مركّز عليه بالكيبورد: نترك للمتصفح سلوكه الطبيعي
      if (tag === 'BUTTON' || tag === 'A') return;

      switch (event.key) {
        case ' ':
        case 'Spacebar':
        case 'k':
        case 'K':
          event.preventDefault();
          togglePlay();
          break;
        case 'ArrowRight':
        case 'ArrowUp':
          event.preventDefault();
          seekBy(PLAYER_SEEK_SECONDS);
          break;
        case 'ArrowLeft':
        case 'ArrowDown':
          event.preventDefault();
          seekBy(-PLAYER_SEEK_SECONDS);
          break;
        case 'f':
        case 'F':
          event.preventDefault();
          toggleFullscreen();
          break;
        case 'Escape':
          if (expanded) setExpanded(false);
          setSpeedOpen(false);
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded, isFullscreen, seekBy, toggleFullscreen, togglePlay]);

  /* ───────────── تلميح الاختصارات + تلميح تدوير الهاتف ───────────── */
  useEffect(() => {
    if (!hintVisible) return;
    const timer = window.setTimeout(() => setHintVisible(false), SHORTCUT_HINT_MS);
    return () => window.clearTimeout(timer);
  }, [hintVisible]);

  useEffect(() => {
    const portrait = window.matchMedia?.('(orientation: portrait)').matches ?? false;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    if (!portrait || !coarse || window.innerWidth >= 900) return;
    try {
      if (window.localStorage.getItem(STORAGE_KEYS.playerRotateTip) === '1') return;
      window.localStorage.setItem(STORAGE_KEYS.playerRotateTip, '1');
    } catch {
      /* لا تخزين */
    }
    setRotateTip(true);
    const timer = window.setTimeout(() => setRotateTip(false), 5000);
    return () => window.clearTimeout(timer);
  }, []);

  /* ───────────── الجودة العالية (اختيارية): إطار كبير مصغّر بصرياً ───────────── */
  const toggleHighQuality = useCallback(() => {
    const next = !highQuality;
    setHighQuality(next);
    storeValue(STORAGE_KEYS.playerHighQuality, next ? '1' : '0');
    showControls();
  }, [highQuality, showControls]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const apply = () => {
      const iframe = mount.querySelector('iframe');
      if (!iframe) return;
      if (!highQuality) {
        iframe.style.removeProperty('width');
        iframe.style.removeProperty('height');
        iframe.style.removeProperty('transform');
        iframe.style.removeProperty('transform-origin');
        return;
      }
      const width = mount.clientWidth;
      const height = mount.clientHeight;
      if (width <= 0 || height <= 0) return;
      // في ملء الشاشة تصير الحاوية أطول من 16:9، فنوسّط الفيديو بدل ما يتزق لفوق
      const scale = Math.min(width / HIGH_QUALITY_WIDTH, height / HIGH_QUALITY_HEIGHT);
      const offsetX = (width - HIGH_QUALITY_WIDTH * scale) / 2;
      const offsetY = (height - HIGH_QUALITY_HEIGHT * scale) / 2;
      iframe.style.width = `${HIGH_QUALITY_WIDTH}px`;
      iframe.style.height = `${HIGH_QUALITY_HEIGHT}px`;
      iframe.style.transformOrigin = 'top left';
      iframe.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${scale})`;
    };

    apply();
    // ملء الشاشة وتدوير الهاتف يغيّران عرض الحاوية، فنعيد حساب التصغير
    const observer = new ResizeObserver(apply);
    observer.observe(mount);
    return () => observer.disconnect();
  }, [highQuality, ready]);

  /* ───────────── شريط التقدم القابل للسحب ───────────── */
  const positionFromPointer = useCallback((clientX: number): number | null => {
    const track = trackRef.current;
    const total = stateRef.current.duration;
    if (!track || total <= 0) return null;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return null;
    // شريط التقدم يسير من اليسار لليمين مثل يوتيوب حتى مع اتجاه الصفحة العربي
    const ratio = clampNumber((clientX - rect.left) / rect.width, 0, 1);
    return ratio * total;
  }, []);

  const handleTrackPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const position = positionFromPointer(event.clientX);
    if (position === null) return;
    dragRef.current = { active: true, wasPlaying: stateRef.current.playing };
    if (stateRef.current.playing) {
      try {
        playerRef.current?.pauseVideo();
      } catch {
        /* نتجاهل */
      }
    }
    setSeekPreview(position);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* المتصفح لا يدعم التقاط المؤشر */
    }
    showControls();
  };

  const handleTrackPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const position = positionFromPointer(event.clientX);
    if (position !== null) setSeekPreview(position);
  };

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (!dragRef.current.active) return;
    const { wasPlaying } = dragRef.current;
    dragRef.current = { active: false, wasPlaying: false };
    const position = cancelled ? (seekPreview ?? stateRef.current.current) : (positionFromPointer(event.clientX) ?? seekPreview ?? stateRef.current.current);
    setSeekPreview(null);
    seekTo(position);
    if (wasPlaying) {
      try {
        playerRef.current?.playVideo();
      } catch {
        /* نتجاهل */
      }
    }
  };

  const displayedTime = seekPreview ?? current;
  const progressPercent = duration > 0 ? clampNumber((displayedTime / duration) * 100, 0, 100) : 0;
  const showBigPlay = ready && !error && !playing && !buffering;
  const hideControls = !controlsVisible && !speedOpen && seekPreview === null;

  const volumeIcon = useMemo(() => {
    if (muted || volume === 0) return <VolumeX className="h-5 w-5" />;
    if (volume < 50) return <Volume1 className="h-5 w-5" />;
    return <Volume2 className="h-5 w-5" />;
  }, [muted, volume]);

  return (
    <div
      ref={wrapperRef}
      dir="ltr"
      tabIndex={0}
      role="region"
      aria-label={title ? `مشغل فيديو: ${title}` : 'مشغل فيديو'}
      onMouseMove={showControls}
      onMouseLeave={() => {
        if (stateRef.current.playing && !dragRef.current.active) setControlsVisible(false);
      }}
      onFocus={showControls}
      onContextMenu={(event) => event.preventDefault()}
      onDragStart={(event) => event.preventDefault()}
      className={cn(
        'player-dark relative aspect-video w-full select-none overflow-hidden rounded-2xl bg-navy-950 text-white outline-none focus-visible:ring-2 focus-visible:ring-gold-400',
        isFullscreen && 'aspect-auto h-full w-full rounded-none',
        expanded && 'fixed inset-0 z-[90]',
        hideControls && 'cursor-none',
        className,
      )}
    >
      {/* حاوية الـ iframe الذي يبنيه YouTube API — بلا أي تفاعل مباشر */}
      <div
        ref={mountRef}
        className="absolute inset-0 h-full w-full [&>iframe]:absolute [&>iframe]:inset-0 [&>iframe]:h-full [&>iframe]:w-full [&>iframe]:border-0 [&>iframe]:pointer-events-none"
      />

      {/* شاشة التحميل (Skeleton) قبل جهوزية المشغل */}
      {!ready && !error && (
        <div className="absolute inset-0 z-10 flex flex-col justify-between bg-navy-950 p-4 sm:p-6" role="status" aria-live="polite">
          <div className="flex items-center gap-3" aria-hidden>
            <div className="player-skeleton h-9 w-9 rounded-full" />
            <div className="space-y-2">
              <div className="player-skeleton h-3 w-40 rounded-full" />
              <div className="player-skeleton h-2.5 w-24 rounded-full" />
            </div>
          </div>
          <div className="flex flex-col items-center gap-3" aria-hidden>
            <div className="player-skeleton grid h-20 w-20 place-items-center rounded-full">
              <Loader2 className="h-8 w-8 animate-spin text-gold-400" />
            </div>
          </div>
          <div className="space-y-3" aria-hidden>
            <div className="player-skeleton h-1.5 w-full rounded-full" />
            <div className="flex items-center gap-2">
              <div className="player-skeleton h-9 w-9 rounded-xl" />
              <div className="player-skeleton h-9 w-9 rounded-xl" />
              <div className="player-skeleton h-9 w-9 rounded-xl" />
              <div className="player-skeleton h-9 w-9 rounded-xl" />
              <div className="player-skeleton ms-2 h-4 w-24 rounded-full" />
              <div className="flex-1" />
              <div className="player-skeleton h-9 w-12 rounded-xl" />
              <div className="player-skeleton h-9 w-9 rounded-xl" />
            </div>
          </div>
          <span className="sr-only">جاري تجهيز المشغل…</span>
        </div>
      )}

      {/* صورة مصغّرة قبل أول تشغيل */}
      {ready && !error && !started && <Poster videoId={videoId} />}

      {/* تعتيم خفيف عند الإيقاف المؤقت لإخفاء واجهة يوتيوب */}
      {ready && !error && started && !playing && (
        <div className="pointer-events-none absolute inset-0 z-10 bg-navy-950/65 transition-opacity" aria-hidden />
      )}

      {/* طبقة شفافة كاملة: تمنع أي نقرة أو كليك يمين تفتح يوتيوب أو تظهر قائمة */}
      {ready && !error && (
        <div
          data-testid="player-shield"
          className="absolute inset-0 z-10"
          onClick={() => {
            // النقرة على الفيديو تُظهر الأزرار أو تخفيها فقط — التشغيل والإيقاف من الزر الأوسط وشريط التحكم
            toggleControls();
            focusPlayer();
          }}
          onDoubleClick={toggleFullscreen}
          onContextMenu={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
        />
      )}

      <Watermark text={watermarkText} />

      {/* زر التشغيل الكبير + خيار «ابدأ من الأول» */}
      {showBigPlay && !hideControls && (
        <>
          <button
            type="button"
            onClick={() => {
              play();
              focusPlayer();
            }}
            aria-label="تشغيل الفيديو"
            className="absolute left-1/2 top-1/2 z-20 grid h-20 w-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-gold-500 text-navy-950 shadow-gold transition-transform duration-300 hover:scale-105 focus-visible:scale-105 sm:h-24 sm:w-24"
          >
            <Play className="ms-1 h-9 w-9 fill-current sm:h-11 sm:w-11" />
          </button>
          {resumeAt !== null && !started && (
            <div
              dir="rtl"
              className="absolute left-1/2 top-[calc(50%+3.25rem)] z-20 flex w-max max-w-[90%] -translate-x-1/2 flex-col items-center gap-2 sm:top-[calc(50%+4rem)]"
            >
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  resumeFromSaved();
                  focusPlayer();
                }}
                className="rounded-full bg-navy-950/75 px-3 py-1 text-xs font-semibold text-white/90 backdrop-blur transition hover:bg-navy-950/90 sm:text-sm"
              >
                كمّل من <span dir="ltr" className="tabular-nums font-bold text-gold-300">{formatClock(resumeAt)}</span>
              </button>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  play(true);
                  focusPlayer();
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-bold text-white backdrop-blur transition hover:bg-white/20 sm:text-sm"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                ابدأ من الأول
              </button>
            </div>
          )}
        </>
      )}

      {/* زر الإيقاف المؤقت في المنتصف أثناء التشغيل — التشغيل والإيقاف من الزر الأوسط وحده */}
      {ready && !error && started && playing && !hideControls && (
        <button
          type="button"
          onClick={() => {
            togglePlay();
            focusPlayer();
          }}
          aria-label="إيقاف مؤقت"
          className="pointer-events-auto absolute left-1/2 top-1/2 z-20 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/25 bg-white/10 text-white/90 backdrop-blur-sm transition hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-gold-400 sm:h-20 sm:w-20"
        >
          <Pause className="h-7 w-7 fill-current sm:h-8 sm:w-8" />
        </button>
      )}

      {/* مؤشر التحميل المؤقت */}
      {ready && !error && buffering && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-navy-950/70 backdrop-blur-sm">
          <Loader2 className="h-8 w-8 animate-spin text-gold-400" />
        </div>
      )}

      {/* رسالة خطأ واضحة بدل الشاشة البيضاء */}
      {error && (
        <div
          role="alert"
          dir="rtl"
          className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-navy-950 px-6 text-center"
        >
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-red-500/15 text-red-300">
            <AlertTriangle className="h-7 w-7" />
          </span>
          <h3 className="text-lg font-extrabold text-white">تعذّر تشغيل الفيديو</h3>
          <p className="max-w-md text-sm leading-relaxed text-white/80">{error}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-1 rounded-xl bg-gold-500 px-5 py-2.5 text-sm font-bold text-navy-950 transition hover:bg-gold-400"
          >
            إعادة تحميل الصفحة
          </button>
        </div>
      )}

      {/* تلميح اختصارات الكيبورد */}
      {hintVisible && !error && (
        <div
          dir="rtl"
          className="pointer-events-none absolute inset-x-0 top-3 z-30 mx-auto hidden w-fit max-w-[92%] rounded-full bg-navy-950/80 px-4 py-2 text-xs font-semibold text-white/90 backdrop-blur sm:block"
        >
          اختصارات الكيبورد: مسافة = تشغيل/إيقاف • الأسهم = تقديم/تأخير • F = ملء الشاشة
        </div>
      )}

      {/* تلميح تدوير الهاتف */}
      {rotateTip && !error && (
        <div
          dir="rtl"
          className="pointer-events-none absolute inset-x-0 top-3 z-30 mx-auto w-fit max-w-[90%] rounded-full bg-navy-950/80 px-4 py-2 text-xs font-semibold text-white backdrop-blur"
        >
          لمشاهدة أفضل دوّر الهاتف بالعرض
        </div>
      )}

      {/* أزرار التحكم */}
      {ready && !error && (
        <div
          className={cn(
            'pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-navy-950/95 via-navy-950/60 to-transparent px-3 pb-2.5 pt-10 transition-opacity duration-300 sm:px-5 sm:pb-4',
            hideControls ? 'pointer-events-none opacity-0' : 'opacity-100',
          )}
        >
          {/* الوقت على شاشات الموبايل */}
          <div className="mb-0.5 flex items-center justify-between text-[11px] font-semibold tabular-nums text-white/85 sm:hidden">
            <span>{formatClock(displayedTime)}</span>
            <span>{formatClock(duration)}</span>
          </div>

          {/* شريط التقدم */}
          <div
            ref={trackRef}
            role="slider"
            tabIndex={0}
            aria-label="شريط تقدم الفيديو"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(displayedTime)}
            aria-valuetext={`${formatClock(displayedTime)} من ${formatClock(duration)}`}
            onPointerDown={handleTrackPointerDown}
            onPointerMove={handleTrackPointerMove}
            onPointerUp={(event) => finishDrag(event, false)}
            onPointerCancel={(event) => finishDrag(event, true)}
            className="pointer-events-auto group/track relative mb-1 flex h-6 cursor-pointer touch-none items-center"
          >
            <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/25 transition-all group-hover/track:h-2">
              <div className="absolute inset-y-0 left-0 bg-gold-400" style={{ width: `${progressPercent}%` }} />
            </div>
            <span
              className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-md transition-transform group-hover/track:scale-125"
              style={{ left: `${progressPercent}%` }}
            />
            {seekPreview !== null && (
              <span
                className="pointer-events-none absolute bottom-full -translate-x-1/2 rounded-lg bg-navy-950/95 px-2 py-0.5 text-[11px] font-bold tabular-nums text-white shadow"
                style={{ left: `${progressPercent}%` }}
              >
                {formatClock(seekPreview)}
              </span>
            )}
          </div>

          {/* صف الأزرار */}
          <div className="flex items-center gap-0.5 sm:gap-1.5">
            <ControlButton label={playing ? 'إيقاف مؤقت' : 'تشغيل'} onClick={togglePlay} onActivate={focusPlayer}>
              {playing ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 fill-current" />}
            </ControlButton>

            <ControlButton
              label={`رجوع ${PLAYER_SEEK_SECONDS} ثوانٍ`}
              onClick={() => seekBy(-PLAYER_SEEK_SECONDS)}
              onActivate={focusPlayer}
            >
              <RotateCcw className="h-5 w-5" />
            </ControlButton>

            <ControlButton
              label={`تقديم ${PLAYER_SEEK_SECONDS} ثوانٍ`}
              onClick={() => seekBy(PLAYER_SEEK_SECONDS)}
              onActivate={focusPlayer}
            >
              <RotateCw className="h-5 w-5" />
            </ControlButton>

            {/* الصوت */}
            <ControlButton
              label={muted ? 'إلغاء كتم الصوت' : 'كتم الصوت'}
              onClick={() => applyVolume(muted ? Math.max(volume, 10) : volume, !muted)}
              onActivate={focusPlayer}
            >
              {volumeIcon}
            </ControlButton>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={muted ? 0 : volume}
              aria-label="مستوى الصوت"
              onChange={(event) => applyVolume(Number(event.target.value), Number(event.target.value) === 0)}
              onPointerUp={focusPlayer}
              className="pointer-events-auto hidden h-1.5 w-20 cursor-pointer accent-gold-400 sm:block"
            />

            {/* الوقت */}
            <div className="ms-1.5 hidden items-center gap-1 text-sm font-semibold tabular-nums text-white/90 sm:flex">
              <span>{formatClock(displayedTime)}</span>
              <span className="text-white/50">/</span>
              <span>{formatClock(duration)}</span>
            </div>

            <div className="flex-1" />

            {/* الجودة العالية — اختيارية، مطفأة افتراضياً حتى لا يستهلك نت أكتر */}
            <ControlButton
              label={highQuality ? 'الجودة العالية مفعّلة — اضغط للرجوع للافتراضي' : 'الجودة الافتراضية — اضغط لتشغيل الجودة العالية'}
              onClick={toggleHighQuality}
              onActivate={focusPlayer}
              pressed={highQuality}
              className={cn(
                'w-auto whitespace-nowrap px-1.5 text-[11px] font-bold',
                highQuality && 'bg-gold-500/20 text-gold-300',
              )}
            >
              {highQuality ? 'عالي الجودة' : 'افتراضي'}
            </ControlButton>

            {/* السرعة */}
            <div className="relative">
              <ControlButton
                label="سرعة التشغيل"
                onClick={() => {
                  setSpeedOpen((open) => !open);
                  showControls();
                }}
                onActivate={focusPlayer}
                className="w-auto min-w-[2.5rem] px-1.5 text-sm font-bold tabular-nums"
              >
                {speed}×
              </ControlButton>
              {speedOpen && (
                <div
                  role="menu"
                  aria-label="سرعة التشغيل"
                  className="pointer-events-auto absolute bottom-12 right-0 z-30 w-28 overflow-hidden rounded-xl border border-white/10 bg-navy-950/95 py-1 shadow-card backdrop-blur"
                >
                  {speeds.map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      role="menuitem"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => changeSpeed(rate)}
                      className={cn(
                        'flex w-full items-center justify-between px-3 py-2 text-sm font-semibold text-white transition hover:bg-white/10',
                        rate === speed && 'bg-gold-500/20 text-gold-300',
                      )}
                    >
                      <span>{rate}×</span>
                      {rate === speed && <span aria-hidden>✓</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* ملء الشاشة */}
            <ControlButton label={isFullscreen ? 'الخروج من ملء الشاشة' : 'ملء الشاشة'} onClick={toggleFullscreen} onActivate={focusPlayer}>
              {isFullscreen ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
            </ControlButton>
          </div>
        </div>
      )}
    </div>
  );
}
