import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import type {
  ThumbnailConceptVariant,
  ThumbnailVisualSettings,
} from '../../types/studio.types';
import {
  getThumbnailDimensions,
  renderThumbnailFrame,
  type ThumbnailRedditMeta,
} from './thumbnailRenderer';

export interface ThumbnailPreviewCanvasHandle {
  downloadThumbnail: (format: 'png' | 'jpeg', filenameBase: string) => void;
  getCanvasElement: () => HTMLCanvasElement | null;
}

interface ThumbnailPreviewCanvasProps {
  variant: ThumbnailConceptVariant;
  settings: ThumbnailVisualSettings;
  redditMeta: ThumbnailRedditMeta;
  backdropSrc?: string | null;
  onExportError?: (message: string) => void;
}

function sanitizeFilename(base: string): string {
  const cleaned = base
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return cleaned || 'dope-thumbnail';
}

export const ThumbnailPreviewCanvas = forwardRef<
  ThumbnailPreviewCanvasHandle,
  ThumbnailPreviewCanvasProps
>(function ThumbnailPreviewCanvas(
  { variant, settings, redditMeta, backdropSrc, onExportError },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const revokeTimersRef = useRef<Array<{ timerId: number; url: string }>>([]);

  const { width, height } = getThumbnailDimensions(settings.aspectRatio);

  // Cleanup de timers de revoke pendentes ao desmontar
  useEffect(() => {
    const timers = revokeTimersRef.current;
    return () => {
      for (const entry of timers) {
        window.clearTimeout(entry.timerId);
        URL.revokeObjectURL(entry.url);
      }
      timers.length = 0;
    };
  }, []);

  // Carrega imagem de fundo com fallback gracioso em caso de erro
  useEffect(() => {
    if (!backdropSrc) {
      setLoadedImage(null);
      return;
    }

    let cancelled = false;
    const img = new Image();
    const isRemoteHttp =
      backdropSrc.startsWith('http://') || backdropSrc.startsWith('https://');
    if (isRemoteHttp) {
      img.crossOrigin = 'anonymous';
    }

    img.onload = () => {
      if (!cancelled) {
        setLoadedImage(img);
      }
    };

    img.onerror = () => {
      if (!cancelled) {
        setLoadedImage(null);
      }
    };

    img.src = backdropSrc;

    return () => {
      cancelled = true;
      img.onload = null;
      img.onerror = null;
    };
  }, [backdropSrc]);

  // Re-renderiza o canvas ao vivo sempre que qualquer configuração ou variante mudar
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderThumbnailFrame({
      ctx,
      width,
      height,
      variant,
      settings,
      redditMeta,
      backdropImage: loadedImage,
    });
  }, [height, loadedImage, redditMeta, settings, variant, width]);

  useImperativeHandle(
    ref,
    () => ({
      getCanvasElement: () => canvasRef.current,
      downloadThumbnail: (format: 'png' | 'jpeg', filenameBase: string) => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';
        const quality = format === 'jpeg' ? 0.94 : undefined;
        const ext = format === 'jpeg' ? 'jpg' : 'png';
        const safeName = sanitizeFilename(filenameBase);

        try {
          canvas.toBlob(
            (blob) => {
              if (!blob) {
                onExportError?.('Não foi possível gerar o arquivo de imagem da thumbnail.');
                return;
              }

              const objectUrl = URL.createObjectURL(blob);
              const anchor = document.createElement('a');
              anchor.href = objectUrl;
              anchor.download = `${safeName}-${settings.aspectRatio.replace(':', 'x')}.${ext}`;
              document.body.appendChild(anchor);
              anchor.click();
              document.body.removeChild(anchor);

              const timerId = window.setTimeout(() => {
                URL.revokeObjectURL(objectUrl);
                revokeTimersRef.current = revokeTimersRef.current.filter(
                  (entry) => entry.timerId !== timerId,
                );
              }, 1000);
              revokeTimersRef.current.push({ timerId, url: objectUrl });
            },
            mimeType,
            quality,
          );
        } catch {
          onExportError?.(
            'A imagem de fundo bloqueou a exportação (CORS). Use Arte IA, Frame do Vídeo ou Upload Local.',
          );
        }
      },
    }),
    [onExportError, settings.aspectRatio],
  );

  return (
    <div
      className={`relative mx-auto overflow-hidden rounded-2xl border border-slate-700/80 bg-black shadow-2xl shadow-black/60 ${
        settings.aspectRatio === '9:16'
          ? 'aspect-[9/16] max-h-[68vh] w-auto max-w-full'
          : 'aspect-video w-full'
      }`}
    >
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        className="block h-full w-full"
      />
    </div>
  );
});
