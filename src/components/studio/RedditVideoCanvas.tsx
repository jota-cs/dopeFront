import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import type {
  AspectRatio,
  BackgroundConfig,
  GeneratedStudioScript,
  RedditCardTheme,
  VisualReadingMode,
} from '../../types/studio.types';
import type { TimedSegment } from '../../utils/timelineSync';
import {
  drawProceduralBackground,
  renderRedditVideoFrame,
} from './canvasRenderer';

export interface RedditVideoCanvasHandle {
  getCanvasElement: () => HTMLCanvasElement | null;
  getVideoElement: () => HTMLVideoElement | null;
  captureBackgroundFrameDataUrl: (targetAspectRatio: AspectRatio) => string | null;
}

interface RedditVideoCanvasProps {
  aspectRatio: AspectRatio;
  script: GeneratedStudioScript;
  timedSegments: TimedSegment[];
  currentTimeSec: number;
  isPlaying: boolean;
  visualMode: VisualReadingMode;
  cardTheme: RedditCardTheme;
  accentColor: string;
  background: BackgroundConfig;
  onCorsFallback?: () => void;
}

export const RedditVideoCanvas = forwardRef<RedditVideoCanvasHandle, RedditVideoCanvasProps>(
  function RedditVideoCanvas(
    {
      aspectRatio,
      script,
      timedSegments,
      currentTimeSec,
      isPlaying,
      visualMode,
      cardTheme,
      accentColor,
      background,
      onCorsFallback,
    },
    ref,
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const corsNotifiedForUrlRef = useRef<string | null>(null);
    const latestBgRef = useRef<BackgroundConfig>(background);
    const latestTimeRef = useRef<number>(currentTimeSec);

    latestBgRef.current = background;
    latestTimeRef.current = currentTimeSec;

    const width = aspectRatio === '9:16' ? 1080 : 1920;
    const height = aspectRatio === '9:16' ? 1920 : 1080;

    useImperativeHandle(ref, () => ({
      getCanvasElement: () => canvasRef.current,
      getVideoElement: () => videoRef.current,
      captureBackgroundFrameDataUrl: (targetAspectRatio: AspectRatio) => {
        const targetW = targetAspectRatio === '9:16' ? 1080 : 1280;
        const targetH = targetAspectRatio === '9:16' ? 1920 : 720;
        const currentBg = latestBgRef.current;
        const currentTime = latestTimeRef.current;
        const videoEl = videoRef.current;

        const renderProceduralToDataUrl = (): string | null => {
          const safeCanvas = document.createElement('canvas');
          safeCanvas.width = targetW;
          safeCanvas.height = targetH;
          const safeCtx = safeCanvas.getContext('2d');
          if (!safeCtx) return null;
          drawProceduralBackground(
            safeCtx,
            targetW,
            targetH,
            currentBg.proceduralPreset,
            currentTime,
          );
          return safeCanvas.toDataURL('image/jpeg', 0.92);
        };

        if (
          currentBg.type !== 'procedural' &&
          currentBg.videoUrl &&
          videoEl &&
          videoEl.readyState >= 2 &&
          videoEl.videoWidth > 0 &&
          videoEl.videoHeight > 0
        ) {
          const offscreen = document.createElement('canvas');
          offscreen.width = targetW;
          offscreen.height = targetH;
          const offCtx = offscreen.getContext('2d');
          if (!offCtx) return null;

          try {
            const vw = videoEl.videoWidth;
            const vh = videoEl.videoHeight;
            const scale = Math.max(targetW / vw, targetH / vh);
            const drawW = vw * scale;
            const drawH = vh * scale;
            const offsetX = (targetW - drawW) / 2;
            const offsetY = (targetH - drawH) / 2;

            offCtx.drawImage(videoEl, offsetX, offsetY, drawW, drawH);
            // Valida ausência de taint CORS antes de exportar
            offCtx.getImageData(0, 0, 1, 1);
            return offscreen.toDataURL('image/jpeg', 0.92);
          } catch {
            // Canvas contaminado por CORS: recria canvas limpo com procedural
            onCorsFallback?.();
            return renderProceduralToDataUrl();
          }
        }

        return renderProceduralToDataUrl();
      },
    }), [onCorsFallback]);

    // Limpa flag de aviso quando troca a URL do background
    useEffect(() => {
      corsNotifiedForUrlRef.current = null;
    }, [background.type, background.videoUrl]);

    // Sincroniza reprodução do vídeo de background oculto com o preview
    useEffect(() => {
      const videoEl = videoRef.current;
      if (!videoEl || background.type === 'procedural' || !background.videoUrl) {
        return;
      }

      if (isPlaying) {
        void videoEl.play().catch(() => undefined);
      } else {
        videoEl.pause();
      }
    }, [isPlaying, background.type, background.videoUrl]);

    // Ajusta currentTime do vídeo em saltos grandes de scrub
    useEffect(() => {
      const videoEl = videoRef.current;
      if (!videoEl || background.type === 'procedural' || !background.videoUrl) {
        return;
      }
      if (!Number.isFinite(videoEl.duration) || videoEl.duration <= 0) return;

      const targetTime = currentTimeSec % videoEl.duration;
      if (Math.abs(videoEl.currentTime - targetTime) > 0.45) {
        try {
          videoEl.currentTime = targetTime;
        } catch {
          // Ignora caso metadata ainda esteja carregando.
        }
      }
    }, [currentTimeSec, background.type, background.videoUrl]);

    // Renderiza frame atual no canvas
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      renderRedditVideoFrame({
        ctx,
        width,
        height,
        aspectRatio,
        script,
        timedSegments,
        currentTimeSec,
        visualMode,
        cardTheme,
        accentColor,
        background,
        backgroundVideoEl: videoRef.current,
        onCorsFallback: () => {
          const urlKey = background.videoUrl ?? 'external';
          if (corsNotifiedForUrlRef.current !== urlKey) {
            corsNotifiedForUrlRef.current = urlKey;
            onCorsFallback?.();
          }
        },
      });
    }, [
      accentColor,
      aspectRatio,
      background,
      cardTheme,
      currentTimeSec,
      height,
      onCorsFallback,
      script,
      timedSegments,
      visualMode,
      width,
    ]);

    const showExternalCrossOrigin = background.type === 'external_url';

    return (
      <div
        className={`relative mx-auto overflow-hidden rounded-2xl border border-slate-700/80 bg-black shadow-2xl shadow-black/60 ${
          aspectRatio === '9:16'
            ? 'aspect-[9/16] max-h-[72vh] w-auto max-w-full'
            : 'aspect-video w-full'
        }`}
      >
        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          className="block h-full w-full"
        />

        {background.type !== 'procedural' && background.videoUrl && (
          <video
            ref={videoRef}
            src={background.videoUrl}
            crossOrigin={showExternalCrossOrigin ? 'anonymous' : undefined}
            muted
            loop
            playsInline
            preload="auto"
            className="pointer-events-none absolute h-px w-px opacity-0"
            onError={() => {
              const urlKey = background.videoUrl ?? 'external';
              if (corsNotifiedForUrlRef.current !== urlKey) {
                corsNotifiedForUrlRef.current = urlKey;
                onCorsFallback?.();
              }
            }}
          />
        )}
      </div>
    );
  },
);
