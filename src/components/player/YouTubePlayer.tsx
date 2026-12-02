import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Play, RotateCcw } from 'lucide-react';
import { PROGRESS_SAVE_INTERVAL_SECONDS } from '@/lib/constants';
import { loadYouTubeApi, YOUTUBE_HOST, YOUTUBE_PLAYER_VARS, youtubeErrorMessage, type YTPlayerInstance } from '@/lib/youtube';
import { getErrorMessage } from '@/lib/errors';
import { formatDuration } from '@/lib/utils';
import { Button, Spinner } from '@/components/ui';
import { Watermark } from './Watermark';

export interface WatchProgressPayload {
  position: number;
  watchedSeconds: number;
  duration: number;
}

interface YouTubePlayerProps {
  videoId: string;
  /** نص العلامة المائية: اسم الطالب + رقم الهاتف */
  watermarkText: string;
  /** آخر موضع توقف عنده الطالب (بالثواني) */
  initialPosition: number;
  /** إجمالي الثواني التي شاهدها الطالب سابقاً (حتى لا تضيع نسبة المشاهدة) */
  initialWatchedSeconds: number;
  /** يُستدعى كل 10 ثوانٍ أثناء المشاهدة وعند الإيقاف المؤقت والانتهاء */
  onProgress: (payload: WatchProgressPayload) => void;
  onReady?: (duration: number) => void;
  onEnded?: () => void;
  className?: string;
}

const OVERLAY_STYLE: React.CSSProperties = {
  position: 'absolute',
  background: 'transparent',
  zIndex: 20,
  pointerEvents: 'auto',
};

function swallow(event: React.SyntheticEvent) {
  event.preventDefault();
  event.stopPropagation();
}

/**
 * مشغل يوتيوب مخصّص:
 *  - youtube-nocookie.com مع rel=0 و modestbranding=1 و controls=1 و playsinline=1 و iv_load_policy=3 و fs=1
 *  - طبقات شفافة فوق هوية يوتيوب (الشريط العلوي + زر المشاركة + الشعار)
 *  - علامة مائية متحركة، ومنع النقر الأيمن على منطقة الفيديو بالكامل
 *  - حفظ الموضع كل 10 ثوانٍ، وسؤال "تكمل منين ما وقفت؟" عند الفتح
 */
export function YouTubePlayer({
  videoId,
  watermarkText,
  initialPosition,
  initialWatchedSeconds,
  onProgress,
  onReady,
  onEnded,
  className,
}: YouTubePlayerProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const playingRef = useRef(false);
  const positionRef = useRef(0);
  const watchedRef = useRef(0);
  const durationRef = useRef(0);
  const tickRef = useRef(0);

  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resumeAt, setResumeAt] = useState<number | null>(null);

  const latest = useRef({ onProgress, onReady, onEnded, initialPosition, initialWatchedSeconds });
  latest.current = { onProgress, onReady, onEnded, initialPosition, initialWatchedSeconds };

  const emit = useCallback(() => {
    const duration = durationRef.current;
    if (duration <= 0) return;
    latest.current.onProgress({
      position: Math.min(positionRef.current, duration),
      watchedSeconds: watchedRef.current,
      duration,
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    let host: HTMLDivElement | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;

    setReady(false);
    setError(null);
    setResumeAt(null);
    playingRef.current = false;
    positionRef.current = 0;
    watchedRef.current = Math.max(0, latest.current.initialWatchedSeconds || 0);
    durationRef.current = 0;
    tickRef.current = 0;

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !mountRef.current) return;
        host = document.createElement('div');
        mountRef.current.replaceChildren(host);

        const player = new YT.Player(host, {
          width: '100%',
          height: '100%',
          videoId,
          host: YOUTUBE_HOST,
          playerVars: { ...YOUTUBE_PLAYER_VARS, origin: window.location.origin },
          events: {
            onReady: (event) => {
              if (cancelled) return;
              playerRef.current = event.target;
              const duration = event.target.getDuration() || 0;
              durationRef.current = duration;
              setReady(true);
              latest.current.onReady?.(duration);

              const saved = latest.current.initialPosition;
              if (saved > 5 && (duration === 0 || saved < duration - 5)) {
                setResumeAt(saved);
              }
            },
            onStateChange: (event) => {
              if (cancelled) return;
              if (event.data === YT.PlayerState.PLAYING) {
                playingRef.current = true;
                if (!durationRef.current) durationRef.current = event.target.getDuration() || 0;
                return;
              }
              const wasPlaying = playingRef.current;
              playingRef.current = false;
              if (wasPlaying) {
                positionRef.current = event.target.getCurrentTime() || positionRef.current;
                emit();
              }
              if (event.data === YT.PlayerState.ENDED) latest.current.onEnded?.();
            },
            onError: (event) => {
              if (cancelled) return;
              playingRef.current = false;
              setError(youtubeErrorMessage(event.data));
            },
          },
        });
        playerRef.current = player;

        // عدّاد الثواني: يحسب وقت المشاهدة الفعلي ويحفظ الموضع كل 10 ثوانٍ
        timer = setInterval(() => {
          if (!playingRef.current || !playerRef.current) return;
          const duration = playerRef.current.getDuration() || durationRef.current;
          if (duration > 0) durationRef.current = duration;
          positionRef.current = playerRef.current.getCurrentTime() || 0;
          watchedRef.current = Math.min(watchedRef.current + 1, durationRef.current || Number.MAX_SAFE_INTEGER);
          tickRef.current += 1;
          if (tickRef.current % PROGRESS_SAVE_INTERVAL_SECONDS === 0) emit();
        }, 1000);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(getErrorMessage(err, 'تعذّر تحميل مشغل الفيديو.'));
      });

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      emit(); // حفظ أخير قبل مغادرة المحاضرة
      playingRef.current = false;
      try {
        playerRef.current?.destroy();
      } catch {
        // المشغل أُغلق بالفعل
      }
      playerRef.current = null;
      host?.remove();
    };
  }, [videoId, emit]);

  const continueWatching = () => {
    const at = resumeAt ?? 0;
    playerRef.current?.seekTo(at, true);
    playerRef.current?.playVideo();
    setResumeAt(null);
  };

  const startOver = () => {
    playerRef.current?.seekTo(0, true);
    playerRef.current?.playVideo();
    setResumeAt(null);
  };

  return (
    <div
      className={`relative aspect-video w-full select-none overflow-hidden rounded-2xl bg-navy-950 shadow-card ${className ?? ''}`}
      onContextMenu={(event) => event.preventDefault()}
      onDragStart={(event) => event.preventDefault()}
      onMouseDown={(event) => {
        if (event.button === 2) event.preventDefault();
      }}
    >
      {/* حاوية الـ iframe */}
      <div ref={mountRef} className="absolute inset-0 [&>iframe]:absolute [&>iframe]:inset-0 [&>iframe]:h-full [&>iframe]:w-full [&>iframe]:border-0" />

      {/* طبقة شفافة فوق الشريط العلوي: اسم القناة والصورة الرمزية والعنوان */}
      <div
        style={{ ...OVERLAY_STYLE, top: 0, left: 0, right: 0, height: '60px' }}
        onClick={swallow}
        onContextMenu={swallow}
        onDoubleClick={swallow}
        aria-hidden
      />
      {/* طبقة صغيرة أسفل اليسار فوق زر المشاركة / "المشاهدة على يوتيوب" (فوق شريط التحكم حتى لا تعطل زر التشغيل) */}
      <div
        style={{ ...OVERLAY_STYLE, left: 0, bottom: '48px', width: '132px', height: '46px' }}
        onClick={swallow}
        onContextMenu={swallow}
        onDoubleClick={swallow}
        aria-hidden
      />
      {/* طبقة صغيرة أسفل اليمين فوق شعار يوتيوب (دون تغطية زر ملء الشاشة) */}
      <div
        style={{ ...OVERLAY_STYLE, right: '76px', bottom: 0, width: '74px', height: '48px' }}
        onClick={swallow}
        onContextMenu={swallow}
        onDoubleClick={swallow}
        aria-hidden
      />

      <Watermark text={watermarkText} />

      {!ready && !error && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-navy-950" role="status" aria-live="polite">
          <div className="flex flex-col items-center gap-3">
            <Spinner className="h-9 w-9" />
            <p className="text-sm font-medium text-navy-100/80">جاري تجهيز المحاضرة...</p>
          </div>
        </div>
      )}

      {error && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-navy-950/95 p-6 text-center" role="alert">
          <div className="max-w-md">
            <AlertCircle className="mx-auto h-10 w-10 text-red-400" aria-hidden />
            <p className="mt-3 text-sm font-bold text-white sm:text-base">{error}</p>
            <Button variant="outline" size="sm" className="mt-4 border-white/25 bg-white/5 text-white hover:bg-white/10" onClick={() => window.location.reload()}>
              إعادة تحميل الصفحة
            </Button>
          </div>
        </div>
      )}

      {resumeAt !== null && !error && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-navy-950/85 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-surface p-6 text-center shadow-card animate-fade-up">
            <h3 className="text-lg font-extrabold">تكمل منين ما وقفت؟</h3>
            <p className="mt-1.5 text-sm text-muted">
              آخر مرة توقفت عند الدقيقة <span className="font-bold tabular text-fg" dir="ltr">{formatDuration(resumeAt)}</span>
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <Button variant="gold" size="lg" fullWidth onClick={continueWatching} icon={<Play className="h-4 w-4" aria-hidden />}>
                كمّل من {formatDuration(resumeAt)}
              </Button>
              <Button variant="ghost" size="md" fullWidth onClick={startOver} icon={<RotateCcw className="h-4 w-4" aria-hidden />}>
                ابدأ من الأول
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
