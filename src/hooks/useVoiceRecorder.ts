import { useCallback, useEffect, useRef, useState } from 'react';

export type VoiceRecorderState =
  | 'idle'
  | 'requesting'
  | 'recording'
  | 'stopped'
  | 'error';

export interface AudioInputDeviceOption {
  deviceId: string;
  label: string;
}

export interface UseVoiceRecorderResult {
  state: VoiceRecorderState;
  devices: AudioInputDeviceOption[];
  selectedDeviceId: string;
  setSelectedDeviceId: (deviceId: string) => void;
  elapsedSec: number;
  audioLevel: number;
  audioBlob: Blob | null;
  audioUrl: string | null;
  errorMessage: string | null;
  refreshDevices: () => Promise<void>;
  startRecording: (deviceId?: string) => Promise<void>;
  stopRecording: () => void;
  resetRecording: () => void;
}

function getSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export function useVoiceRecorder(): UseVoiceRecorderResult {
  const [state, setState] = useState<VoiceRecorderState>('idle');
  const [devices, setDevices] = useState<AudioInputDeviceOption[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const audioUrlRef = useRef<string | null>(null);
  const meterContextRef = useRef<AudioContext | null>(null);
  const meterRafRef = useRef<number | null>(null);
  const mountedRef = useRef<boolean>(true);

  const stopMeter = useCallback(() => {
    if (meterRafRef.current !== null) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (meterContextRef.current) {
      const ctx = meterContextRef.current;
      meterContextRef.current = null;
      void ctx.close().catch(() => undefined);
    }
    if (mountedRef.current) {
      setAudioLevel(0);
    }
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopStreamTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const revokeCurrentAudioUrl = useCallback(() => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }, []);

  const refreshDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return;
    }
    try {
      const allDevices = await navigator.mediaDevices.enumerateDevices();
      const audioInputs: AudioInputDeviceOption[] = allDevices
        .filter((d) => d.kind === 'audioinput')
        .map((d, index) => ({
          deviceId: d.deviceId,
          label: d.label || `Microfone ${index + 1}`,
        }));
      if (mountedRef.current) {
        setDevices(audioInputs);
        setSelectedDeviceId((current) => {
          if (current && audioInputs.some((d) => d.deviceId === current)) {
            return current;
          }
          return audioInputs[0]?.deviceId ?? '';
        });
      }
    } catch {
      // Silencioso caso enumerateDevices não seja permitido ainda.
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void refreshDevices();

    const mediaDevices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    const handleDeviceChange = () => {
      void refreshDevices();
    };
    mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);

    return () => {
      mountedRef.current = false;
      mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange);
      stopTimer();
      stopMeter();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignora se já finalizado.
        }
      }
      mediaRecorderRef.current = null;
      stopStreamTracks();
      revokeCurrentAudioUrl();
    };
  }, [refreshDevices, revokeCurrentAudioUrl, stopMeter, stopStreamTracks, stopTimer]);

  const startMeter = useCallback((stream: MediaStream) => {
    try {
      const ctx = new AudioContext();
      meterContextRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!meterContextRef.current || !mountedRef.current) return;
        analyser.getByteTimeDomainData(dataArray);
        let sumSquares = 0;
        for (let i = 0; i < dataArray.length; i += 1) {
          const normalized = (dataArray[i] - 128) / 128;
          sumSquares += normalized * normalized;
        }
        const rms = Math.sqrt(sumSquares / dataArray.length);
        setAudioLevel(Math.min(1, rms * 4.2));
        meterRafRef.current = requestAnimationFrame(tick);
      };
      meterRafRef.current = requestAnimationFrame(tick);
    } catch {
      // Se AudioContext falhar, a gravação continua normalmente sem medidor.
    }
  }, []);

  const startRecording = useCallback(
    async (deviceId?: string) => {
      if (state === 'recording' || state === 'requesting') return;

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setState('error');
        setErrorMessage('Seu navegador não suporta captura de microfone.');
        return;
      }

      if (typeof MediaRecorder === 'undefined') {
        setState('error');
        setErrorMessage('Seu navegador não suporta MediaRecorder.');
        return;
      }

      setErrorMessage(null);
      setState('requesting');

      try {
        const chosenDeviceId = deviceId ?? selectedDeviceId;
        const audioConstraints: MediaTrackConstraints = {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          ...(chosenDeviceId ? { deviceId: { exact: chosenDeviceId } } : {}),
        };

        const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });

        if (!mountedRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        void refreshDevices();

        const mimeType = getSupportedAudioMimeType();
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);

        chunksRef.current = [];
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (event: BlobEvent) => {
          if (event.data && event.data.size > 0) {
            chunksRef.current.push(event.data);
          }
        };

        recorder.onstop = () => {
          stopTimer();
          stopMeter();
          stopStreamTracks();

          if (!mountedRef.current) {
            chunksRef.current = [];
            return;
          }

          const finalMime = recorder.mimeType || mimeType || 'audio/webm';
          const blob = new Blob(chunksRef.current, { type: finalMime });
          chunksRef.current = [];
          revokeCurrentAudioUrl();

          if (blob.size > 0) {
            const url = URL.createObjectURL(blob);
            audioUrlRef.current = url;
            setAudioBlob(blob);
            setAudioUrl(url);
            setState('stopped');
          } else {
            setAudioBlob(null);
            setAudioUrl(null);
            setState('idle');
          }
        };

        recorder.onerror = () => {
          stopTimer();
          stopMeter();
          stopStreamTracks();
          if (mountedRef.current) {
            setState('error');
            setErrorMessage('Ocorreu um erro durante a gravação do microfone.');
          }
        };

        revokeCurrentAudioUrl();
        setAudioBlob(null);
        setAudioUrl(null);
        setElapsedSec(0);
        startedAtRef.current = performance.now();

        startMeter(stream);
        recorder.start(250);
        setState('recording');

        timerRef.current = window.setInterval(() => {
          if (!mountedRef.current) return;
          setElapsedSec((performance.now() - startedAtRef.current) / 1000);
        }, 100);
      } catch (err: unknown) {
        stopTimer();
        stopMeter();
        stopStreamTracks();

        let friendlyMessage = 'Não foi possível acessar o microfone.';
        if (err instanceof DOMException) {
          if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
            friendlyMessage =
              'Permissão de microfone negada. Libere o acesso nas configurações do navegador e tente novamente.';
          } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
            friendlyMessage = 'Nenhum microfone encontrado neste dispositivo.';
          } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
            friendlyMessage = 'O microfone está sendo usado por outro aplicativo.';
          }
        } else if (err instanceof Error && err.message) {
          friendlyMessage = err.message;
        }

        if (mountedRef.current) {
          setState('error');
          setErrorMessage(friendlyMessage);
        }
      }
    },
    [
      refreshDevices,
      revokeCurrentAudioUrl,
      selectedDeviceId,
      startMeter,
      state,
      stopMeter,
      stopStreamTracks,
      stopTimer,
    ],
  );

  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        stopTimer();
        stopMeter();
        stopStreamTracks();
        setState('idle');
      }
    }
  }, [stopMeter, stopStreamTracks, stopTimer]);

  const resetRecording = useCallback(() => {
    stopTimer();
    stopMeter();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignora.
      }
    }
    mediaRecorderRef.current = null;
    stopStreamTracks();
    revokeCurrentAudioUrl();
    chunksRef.current = [];
    setAudioBlob(null);
    setAudioUrl(null);
    setElapsedSec(0);
    setErrorMessage(null);
    setState('idle');
  }, [revokeCurrentAudioUrl, stopMeter, stopStreamTracks, stopTimer]);

  return {
    state,
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    elapsedSec,
    audioLevel,
    audioBlob,
    audioUrl,
    errorMessage,
    refreshDevices,
    startRecording,
    stopRecording,
    resetRecording,
  };
}
