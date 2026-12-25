import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  HyperframesEngineStatus,
  HyperframesQuality,
} from '../types/studio.types';

const ENGINE_URL: string =
  import.meta.env.VITE_HYPERFRAMES_ENGINE_URL || 'http://localhost:4310';

export type HyperframesRenderState = 'idle' | 'rendering' | 'done' | 'error';

export interface StartHyperframesRenderParams {
  html: string;
  hyperframesJson?: string;
  fps?: 30 | 60;
  quality?: HyperframesQuality;
  format?: 'mp4' | 'webm';
  audioBlob?: Blob | null;
  audioFilename?: string;
  backgroundVideoFile?: File | null;
  backgroundFilename?: string;
}

export interface UseHyperframesRendererResult {
  engineUrl: string;
  engineStatus: HyperframesEngineStatus;
  checkingEngine: boolean;
  renderState: HyperframesRenderState;
  renderProgress: number;
  renderStage: string;
  renderMessage: string;
  renderedUrl: string | null;
  renderedFormat: 'mp4' | 'webm';
  renderError: string | null;
  checkEngineHealth: () => Promise<HyperframesEngineStatus>;
  startHyperframesRender: (params: StartHyperframesRenderParams) => Promise<void>;
  cancelRender: () => void;
  cleanupRender: () => void;
}

interface HealthApiResponse {
  status?: unknown;
  engine?: unknown;
  version?: unknown;
  ffmpegReady?: unknown;
  nodeVersion?: unknown;
  busy?: unknown;
}

interface RenderStatusApiResponse {
  active?: unknown;
  progress?: unknown;
  stage?: unknown;
  message?: unknown;
}

function inferAudioFilename(blob: Blob, explicit?: string): string {
  if (explicit && explicit.trim().length > 0) return explicit.trim();
  const mime = blob.type.toLowerCase();
  if (mime.includes('webm')) return 'narration.webm';
  if (mime.includes('ogg')) return 'narration.ogg';
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'narration.mp3';
  if (mime.includes('mp4') || mime.includes('m4a')) return 'narration.m4a';
  return 'narration.wav';
}

function inferBackgroundFilename(file: File, explicit?: string): string {
  if (explicit && explicit.trim().length > 0) return explicit.trim();
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.webm') || file.type.toLowerCase().includes('webm')) {
    return 'background.webm';
  }
  if (lowerName.endsWith('.mov')) return 'background.mov';
  return 'background.mp4';
}

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const data: unknown = await response.json();
    if (typeof data === 'object' && data !== null) {
      const record = data as Record<string, unknown>;
      if (typeof record.message === 'string' && record.message.trim().length > 0) {
        return record.message;
      }
      if (typeof record.error === 'string' && record.error.trim().length > 0) {
        return record.error;
      }
    }
  } catch {
    // Corpo não é JSON; mantém fallback.
  }
  return `${fallback} (HTTP ${response.status})`;
}

export function useHyperframesRenderer(): UseHyperframesRendererResult {
  const [engineStatus, setEngineStatus] = useState<HyperframesEngineStatus>({
    online: false,
  });
  const [checkingEngine, setCheckingEngine] = useState<boolean>(false);
  const [renderState, setRenderState] = useState<HyperframesRenderState>('idle');
  const [renderProgress, setRenderProgress] = useState<number>(0);
  const [renderStage, setRenderStage] = useState<string>('');
  const [renderMessage, setRenderMessage] = useState<string>('');
  const [renderedUrl, setRenderedUrl] = useState<string | null>(null);
  const [renderedFormat, setRenderedFormat] = useState<'mp4' | 'webm'>('mp4');
  const [renderError, setRenderError] = useState<string | null>(null);

  const mountedRef = useRef<boolean>(true);
  const renderedUrlRef = useRef<string | null>(null);
  const healthAbortRef = useRef<AbortController | null>(null);
  const renderAbortRef = useRef<AbortController | null>(null);
  const pollIntervalRef = useRef<number | null>(null);
  const pollAbortRef = useRef<AbortController | null>(null);

  const stopPolling = useCallback(() => {
    if (pollIntervalRef.current !== null) {
      window.clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    if (pollAbortRef.current) {
      pollAbortRef.current.abort();
      pollAbortRef.current = null;
    }
  }, []);

  const revokeRenderedUrl = useCallback(() => {
    if (renderedUrlRef.current) {
      URL.revokeObjectURL(renderedUrlRef.current);
      renderedUrlRef.current = null;
    }
  }, []);

  const cleanupRender = useCallback(() => {
    stopPolling();
    if (renderAbortRef.current) {
      renderAbortRef.current.abort();
      renderAbortRef.current = null;
    }
    revokeRenderedUrl();
    if (mountedRef.current) {
      setRenderedUrl(null);
      setRenderProgress(0);
      setRenderStage('');
      setRenderMessage('');
      setRenderError(null);
      setRenderState('idle');
    }
  }, [revokeRenderedUrl, stopPolling]);

  const cancelRender = useCallback(() => {
    stopPolling();
    if (renderAbortRef.current) {
      renderAbortRef.current.abort();
      renderAbortRef.current = null;
    }
    if (mountedRef.current) {
      setRenderProgress(0);
      setRenderStage('');
      setRenderMessage('Renderização cancelada.');
      setRenderError(null);
      setRenderState('idle');
    }
  }, [stopPolling]);

  const checkEngineHealth = useCallback(async (): Promise<HyperframesEngineStatus> => {
    if (healthAbortRef.current) {
      healthAbortRef.current.abort();
    }
    const controller = new AbortController();
    healthAbortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 2500);

    if (mountedRef.current) {
      setCheckingEngine(true);
    }

    try {
      const response = await fetch(`${ENGINE_URL}/health`, {
        method: 'GET',
        signal: controller.signal,
      });

      if (!response.ok) {
        const offlineStatus: HyperframesEngineStatus = { online: false };
        if (mountedRef.current) setEngineStatus(offlineStatus);
        return offlineStatus;
      }

      const data = (await response.json()) as HealthApiResponse;
      const status: HyperframesEngineStatus = {
        online: data.status === 'ok',
        version: typeof data.version === 'string' ? data.version : undefined,
        ffmpegReady: typeof data.ffmpegReady === 'boolean' ? data.ffmpegReady : undefined,
        busy: typeof data.busy === 'boolean' ? data.busy : undefined,
        nodeVersion: typeof data.nodeVersion === 'string' ? data.nodeVersion : undefined,
      };
      if (mountedRef.current) {
        setEngineStatus(status);
      }
      return status;
    } catch {
      const offlineStatus: HyperframesEngineStatus = { online: false };
      if (mountedRef.current) {
        setEngineStatus(offlineStatus);
      }
      return offlineStatus;
    } finally {
      window.clearTimeout(timeoutId);
      if (healthAbortRef.current === controller) {
        healthAbortRef.current = null;
      }
      if (mountedRef.current) {
        setCheckingEngine(false);
      }
    }
  }, []);

  const pollStatusOnce = useCallback(async () => {
    if (pollAbortRef.current) {
      pollAbortRef.current.abort();
    }
    const controller = new AbortController();
    pollAbortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 2000);

    try {
      const response = await fetch(`${ENGINE_URL}/render/status`, {
        method: 'GET',
        signal: controller.signal,
      });
      if (!response.ok) return;
      const data = (await response.json()) as RenderStatusApiResponse;
      if (!mountedRef.current) return;

      if (typeof data.progress === 'number' && Number.isFinite(data.progress)) {
        setRenderProgress(Math.max(0, Math.min(99, Math.round(data.progress))));
      }
      if (typeof data.stage === 'string') {
        setRenderStage(data.stage);
      }
      if (typeof data.message === 'string') {
        setRenderMessage(data.message);
      }
    } catch {
      // Falha transitória no polling não interrompe o POST /render.
    } finally {
      window.clearTimeout(timeoutId);
      if (pollAbortRef.current === controller) {
        pollAbortRef.current = null;
      }
    }
  }, []);

  const startHyperframesRender = useCallback(
    async (params: StartHyperframesRenderParams): Promise<void> => {
      if (renderAbortRef.current !== null) return;

      stopPolling();
      revokeRenderedUrl();

      const controller = new AbortController();
      renderAbortRef.current = controller;

      const format: 'mp4' | 'webm' = params.format ?? 'mp4';

      if (mountedRef.current) {
        setRenderedUrl(null);
        setRenderedFormat(format);
        setRenderError(null);
        setRenderProgress(2);
        setRenderStage('uploading');
        setRenderMessage('Enviando composição HyperFrames para o motor local...');
        setRenderState('rendering');
      }

      const formData = new FormData();
      formData.append('html', params.html);
      if (params.hyperframesJson) {
        formData.append('hyperframesJson', params.hyperframesJson);
      }
      formData.append('fps', String(params.fps ?? 30));
      formData.append('quality', params.quality ?? 'standard');
      formData.append('format', format);

      if (params.audioBlob && params.audioBlob.size > 0) {
        const audioName = inferAudioFilename(params.audioBlob, params.audioFilename);
        formData.append('audio', params.audioBlob, audioName);
      }

      if (params.backgroundVideoFile) {
        const bgName = inferBackgroundFilename(
          params.backgroundVideoFile,
          params.backgroundFilename,
        );
        formData.append('backgroundVideo', params.backgroundVideoFile, bgName);
      }

      pollIntervalRef.current = window.setInterval(() => {
        void pollStatusOnce();
      }, 800);

      try {
        const response = await fetch(`${ENGINE_URL}/render`, {
          method: 'POST',
          body: formData,
          signal: controller.signal,
        });

        if (!response.ok) {
          const message = await readErrorMessage(
            response,
            'Falha ao renderizar vídeo no motor HyperFrames.',
          );
          throw new Error(message);
        }

        const videoBlob = await response.blob();
        if (videoBlob.size === 0) {
          throw new Error('O motor HyperFrames retornou um arquivo de vídeo vazio.');
        }

        if (controller.signal.aborted || !mountedRef.current) {
          return;
        }

        revokeRenderedUrl();
        const objectUrl = URL.createObjectURL(videoBlob);
        renderedUrlRef.current = objectUrl;
        setRenderedUrl(objectUrl);
        setRenderProgress(100);
        setRenderStage('done');
        setRenderMessage('Vídeo renderizado com sucesso!');
        setRenderState('done');
      } catch (err: unknown) {
        if (controller.signal.aborted) {
          return;
        }
        if (mountedRef.current) {
          const isNetworkError =
            err instanceof TypeError &&
            /fetch|network/i.test(err.message);
          setRenderState('error');
          setRenderStage('error');
          setRenderMessage('');
          setRenderError(
            isNetworkError
              ? `Motor local offline em ${ENGINE_URL}. Inicie com "Set-Location hyperframes-engine; npm run dev" ou baixe o projeto .zip.`
              : err instanceof Error
                ? err.message
                : 'Erro inesperado durante a renderização HyperFrames.',
          );
        }
      } finally {
        stopPolling();
        if (renderAbortRef.current === controller) {
          renderAbortRef.current = null;
        }
      }
    },
    [pollStatusOnce, revokeRenderedUrl, stopPolling],
  );

  useEffect(() => {
    mountedRef.current = true;
    void checkEngineHealth();
    return () => {
      mountedRef.current = false;
      stopPolling();
      if (healthAbortRef.current) {
        healthAbortRef.current.abort();
        healthAbortRef.current = null;
      }
      if (renderAbortRef.current) {
        renderAbortRef.current.abort();
        renderAbortRef.current = null;
      }
      revokeRenderedUrl();
    };
  }, [checkEngineHealth, revokeRenderedUrl, stopPolling]);

  return {
    engineUrl: ENGINE_URL,
    engineStatus,
    checkingEngine,
    renderState,
    renderProgress,
    renderStage,
    renderMessage,
    renderedUrl,
    renderedFormat,
    renderError,
    checkEngineHealth,
    startHyperframesRender,
    cancelRender,
    cleanupRender,
  };
}
