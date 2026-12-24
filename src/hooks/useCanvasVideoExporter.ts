import { useCallback, useEffect, useRef, useState } from 'react';
import {
  renderRedditVideoFrame,
  type CanvasRenderParams,
} from '../components/studio/canvasRenderer';
import type {
  AspectRatio,
  BackgroundConfig,
  GeneratedStudioScript,
  RedditCardTheme,
  VisualReadingMode,
} from '../types/studio.types';
import { buildTimedTimeline } from '../utils/timelineSync';

export type VideoExportState = 'idle' | 'exporting' | 'done' | 'error';

export interface StartExportParams {
  aspectRatio: AspectRatio;
  script: GeneratedStudioScript;
  totalDurationSec: number;
  visualMode: VisualReadingMode;
  cardTheme: RedditCardTheme;
  accentColor: string;
  background: BackgroundConfig;
  audioBlob: Blob | null;
  backgroundVideoEl: HTMLVideoElement | null;
  onCorsFallback?: () => void;
}

export interface UseCanvasVideoExporterResult {
  exportState: VideoExportState;
  exportProgress: number;
  exportedUrl: string | null;
  exportedExtension: string;
  exportMimeType: string;
  exportError: string | null;
  startExport: (params: StartExportParams) => Promise<void>;
  cancelExport: () => void;
  cleanupExport: () => void;
}

function selectBestVideoMimeType(): { mimeType: string; extension: string } {
  const candidates: Array<{ mimeType: string; extension: string }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ];

  if (typeof MediaRecorder !== 'undefined') {
    for (const candidate of candidates) {
      if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
        return candidate;
      }
    }
  }

  return { mimeType: 'video/webm', extension: 'webm' };
}

export function useCanvasVideoExporter(): UseCanvasVideoExporterResult {
  const [exportState, setExportState] = useState<VideoExportState>('idle');
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [exportedUrl, setExportedUrl] = useState<string | null>(null);
  const [exportedExtension, setExportedExtension] = useState<string>('webm');
  const [exportMimeType, setExportMimeType] = useState<string>('video/webm');
  const [exportError, setExportError] = useState<string | null>(null);

  const exportedUrlRef = useRef<string | null>(null);
  const rafRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const activeStreamsRef = useRef<MediaStream[]>([]);
  const cancelledRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);

  const releaseRuntimeResources = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (audioSourceRef.current) {
      try {
        audioSourceRef.current.stop();
      } catch {
        // Já encerrado.
      }
      audioSourceRef.current.disconnect();
      audioSourceRef.current = null;
    }

    if (audioCtxRef.current) {
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      void ctx.close().catch(() => undefined);
    }

    activeStreamsRef.current.forEach((stream) => {
      stream.getTracks().forEach((track) => track.stop());
    });
    activeStreamsRef.current = [];
    recorderRef.current = null;
  }, []);

  const revokeExportedUrl = useCallback(() => {
    if (exportedUrlRef.current) {
      URL.revokeObjectURL(exportedUrlRef.current);
      exportedUrlRef.current = null;
    }
  }, []);

  const cleanupExport = useCallback(() => {
    cancelledRef.current = true;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Ignora.
      }
    }
    releaseRuntimeResources();
    revokeExportedUrl();
    if (mountedRef.current) {
      setExportedUrl(null);
      setExportProgress(0);
      setExportError(null);
      setExportState('idle');
    }
  }, [releaseRuntimeResources, revokeExportedUrl]);

  const cancelExport = useCallback(() => {
    cancelledRef.current = true;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        releaseRuntimeResources();
      }
    } else {
      releaseRuntimeResources();
    }
    if (mountedRef.current) {
      setExportProgress(0);
      setExportState('idle');
    }
  }, [releaseRuntimeResources]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelledRef.current = true;
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // Ignora.
        }
      }
      releaseRuntimeResources();
      revokeExportedUrl();
    };
  }, [releaseRuntimeResources, revokeExportedUrl]);

  const startExport = useCallback(
    async (params: StartExportParams) => {
      if (exportState === 'exporting') return;

      if (typeof MediaRecorder === 'undefined') {
        setExportState('error');
        setExportError('Seu navegador não suporta MediaRecorder para exportação.');
        return;
      }

      cancelledRef.current = false;
      releaseRuntimeResources();
      revokeExportedUrl();
      setExportedUrl(null);
      setExportError(null);
      setExportProgress(0);
      setExportState('exporting');

      const width = params.aspectRatio === '9:16' ? 1080 : 1920;
      const height = params.aspectRatio === '9:16' ? 1920 : 1080;

      const offscreenCanvas = document.createElement('canvas');
      offscreenCanvas.width = width;
      offscreenCanvas.height = height;
      const ctx = offscreenCanvas.getContext('2d');

      if (!ctx) {
        setExportState('error');
        setExportError('Não foi possível inicializar o contexto 2D do Canvas.');
        return;
      }

      const fps = 30;
      const canvasStream = offscreenCanvas.captureStream(fps);
      activeStreamsRef.current.push(canvasStream);

      const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
      let exportDurationSec = Math.max(1, params.totalDurationSec);
      let audioCtx: AudioContext | null = null;
      let audioBuffer: AudioBuffer | null = null;
      let destNode: MediaStreamAudioDestinationNode | null = null;

      try {
        // IMPORTANTE: Nunca usar createMediaElementSource no <audio> de preview.
        // Decodificamos uma cópia limpa diretamente do audioBlob em um AudioContext isolado.
        if (params.audioBlob && params.audioBlob.size > 0) {
          audioCtx = new AudioContext();
          audioCtxRef.current = audioCtx;
          if (audioCtx.state === 'suspended') {
            await audioCtx.resume();
          }
          const arrayBuffer = await params.audioBlob.arrayBuffer();
          if (cancelledRef.current) {
            releaseRuntimeResources();
            return;
          }
          audioBuffer = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
          exportDurationSec = Math.max(exportDurationSec, audioBuffer.duration);
          destNode = audioCtx.createMediaStreamDestination();
          activeStreamsRef.current.push(destNode.stream);
          combinedTracks.push(...destNode.stream.getAudioTracks());
        }

        const timedSegments = buildTimedTimeline(params.script.segments, exportDurationSec);

        // Prepara vídeo de fundo se estiver em modo arquivo/URL
        const bgVideo = params.backgroundVideoEl;
        if (bgVideo && params.background.type !== 'procedural' && params.background.videoUrl) {
          try {
            bgVideo.currentTime = 0;
            bgVideo.muted = true;
            bgVideo.loop = true;
            await bgVideo.play().catch(() => undefined);
          } catch {
            // Se falhar reprodução, o renderer cai automaticamente para procedural.
          }
        }

        const { mimeType, extension } = selectBestVideoMimeType();
        const combinedStream = new MediaStream(combinedTracks);
        activeStreamsRef.current.push(combinedStream);

        const recorder = new MediaRecorder(combinedStream, {
          mimeType,
          videoBitsPerSecond: 8_000_000,
        });
        recorderRef.current = recorder;

        const chunks: Blob[] = [];
        recorder.ondataavailable = (event: BlobEvent) => {
          if (event.data && event.data.size > 0) {
            chunks.push(event.data);
          }
        };

        let corsNotified = false;
        const baseRenderParams: Omit<CanvasRenderParams, 'currentTimeSec'> = {
          ctx,
          width,
          height,
          aspectRatio: params.aspectRatio,
          script: params.script,
          timedSegments,
          visualMode: params.visualMode,
          cardTheme: params.cardTheme,
          accentColor: params.accentColor,
          background: params.background,
          backgroundVideoEl: bgVideo,
          onCorsFallback: () => {
            if (!corsNotified) {
              corsNotified = true;
              params.onCorsFallback?.();
            }
          },
        };

        // Desenha frame inicial antes de iniciar gravação
        renderRedditVideoFrame({
          ...baseRenderParams,
          currentTimeSec: 0,
        });

        await new Promise<void>((resolve, reject) => {
          recorder.onerror = () => {
            reject(new Error('Falha durante a codificação do vídeo pelo MediaRecorder.'));
          };

          recorder.onstop = () => {
            if (cancelledRef.current || !mountedRef.current) {
              releaseRuntimeResources();
              resolve();
              return;
            }

            const finalMime = recorder.mimeType || mimeType;
            const blob = new Blob(chunks, { type: finalMime });
            releaseRuntimeResources();

            if (blob.size === 0) {
              reject(new Error('O arquivo exportado ficou vazio.'));
              return;
            }

            revokeExportedUrl();
            const url = URL.createObjectURL(blob);
            exportedUrlRef.current = url;
            setExportMimeType(finalMime);
            setExportedExtension(finalMime.includes('mp4') ? 'mp4' : extension);
            setExportedUrl(url);
            setExportProgress(100);
            setExportState('done');
            resolve();
          };

          recorder.start(250);

          let startAudioTime = 0;
          if (audioCtx && audioBuffer && destNode) {
            const bufferSource = audioCtx.createBufferSource();
            bufferSource.buffer = audioBuffer;
            bufferSource.connect(destNode);
            audioSourceRef.current = bufferSource;
            startAudioTime = audioCtx.currentTime;
            bufferSource.start(startAudioTime);
          }

          const startPerfTime = performance.now();

          const renderLoop = () => {
            if (cancelledRef.current) {
              if (recorder.state !== 'inactive') {
                recorder.stop();
              }
              return;
            }

            const elapsedSec =
              audioCtx && audioBuffer
                ? Math.max(0, audioCtx.currentTime - startAudioTime)
                : Math.max(0, (performance.now() - startPerfTime) / 1000);

            const clampedTime = Math.min(elapsedSec, exportDurationSec);

            renderRedditVideoFrame({
              ...baseRenderParams,
              currentTimeSec: clampedTime,
            });

            if (mountedRef.current) {
              const pct = Math.min(99, Math.round((clampedTime / exportDurationSec) * 100));
              setExportProgress(pct);
            }

            if (elapsedSec >= exportDurationSec) {
              renderRedditVideoFrame({
                ...baseRenderParams,
                currentTimeSec: exportDurationSec,
              });
              if (recorder.state !== 'inactive') {
                recorder.stop();
              }
              return;
            }

            rafRef.current = requestAnimationFrame(renderLoop);
          };

          rafRef.current = requestAnimationFrame(renderLoop);
        });
      } catch (err: unknown) {
        releaseRuntimeResources();
        if (mountedRef.current && !cancelledRef.current) {
          setExportState('error');
          setExportError(
            err instanceof Error
              ? err.message
              : 'Erro inesperado ao exportar vídeo no navegador.',
          );
        }
      }
    },
    [exportState, releaseRuntimeResources, revokeExportedUrl],
  );

  return {
    exportState,
    exportProgress,
    exportedUrl,
    exportedExtension,
    exportMimeType,
    exportError,
    startExport,
    cancelExport,
    cleanupExport,
  };
}
