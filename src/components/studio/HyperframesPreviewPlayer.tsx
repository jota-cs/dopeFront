import '@hyperframes/player';
import { useEffect, useRef, useState } from 'react';
import type { AspectRatio } from '../../types/studio.types';

interface HyperframesPlayerElement extends HTMLElement {
  src: string;
  controls: boolean;
  loop: boolean;
  play: () => void;
  pause: () => void;
  seek: (timeInSeconds: number, options?: { keepPlaying?: boolean }) => void;
}

interface HyperframesPreviewPlayerProps {
  html: string;
  aspectRatio: AspectRatio;
  loop?: boolean;
  controls?: boolean;
  onError?: (message: string) => void;
}

const DEBOUNCE_MS = 220;

export function HyperframesPreviewPlayer({
  html,
  aspectRatio,
  loop = true,
  controls = true,
  onError,
}: HyperframesPreviewPlayerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<HyperframesPlayerElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const revokeTimerRef = useRef<number | null>(null);
  const previousUrlRef = useRef<string | null>(null);
  const onErrorRef = useRef<typeof onError>(onError);
  const [isUpdating, setIsUpdating] = useState<boolean>(false);

  onErrorRef.current = onError;

  // Mount the custom element once inside the host container
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const el = document.createElement('hyperframes-player') as HyperframesPlayerElement;
    el.className = 'block h-full w-full';

    const handleError = (event: Event) => {
      if (!onErrorRef.current) return;
      const detail =
        event instanceof CustomEvent && typeof event.detail === 'object' && event.detail !== null
          ? (event.detail as Record<string, unknown>)
          : null;
      const msg =
        detail && typeof detail.message === 'string'
          ? detail.message
          : 'Erro ao carregar composição no HyperFrames Player.';
      onErrorRef.current(msg);
    };

    el.addEventListener('error', handleError);
    host.appendChild(el);
    playerRef.current = el;

    return () => {
      el.removeEventListener('error', handleError);
      try {
        el.pause();
      } catch {
        // Element may not have initialized a runtime yet.
      }
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (revokeTimerRef.current !== null) {
        window.clearTimeout(revokeTimerRef.current);
        revokeTimerRef.current = null;
      }
      if (previousUrlRef.current) {
        URL.revokeObjectURL(previousUrlRef.current);
        previousUrlRef.current = null;
      }
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      if (host.contains(el)) {
        host.removeChild(el);
      }
      playerRef.current = null;
    };
  }, []);

  // Keep controls and loop attributes synced without remounting
  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    if (controls) {
      player.setAttribute('controls', '');
    } else {
      player.removeAttribute('controls');
    }
    if (loop) {
      player.setAttribute('loop', '');
    } else {
      player.removeAttribute('loop');
    }
  }, [controls, loop]);

  // Debounce HTML updates and swap Blob ObjectURL safely
  useEffect(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    setIsUpdating(true);

    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      const player = playerRef.current;
      if (!player) {
        setIsUpdating(false);
        return;
      }

      if (revokeTimerRef.current !== null) {
        window.clearTimeout(revokeTimerRef.current);
        revokeTimerRef.current = null;
      }
      if (previousUrlRef.current) {
        URL.revokeObjectURL(previousUrlRef.current);
        previousUrlRef.current = null;
      }

      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const nextUrl = URL.createObjectURL(blob);
      const previousUrl = objectUrlRef.current;
      objectUrlRef.current = nextUrl;

      player.setAttribute('src', nextUrl);

      if (previousUrl) {
        previousUrlRef.current = previousUrl;
        revokeTimerRef.current = window.setTimeout(() => {
          revokeTimerRef.current = null;
          if (previousUrlRef.current) {
            URL.revokeObjectURL(previousUrlRef.current);
            previousUrlRef.current = null;
          }
        }, 700);
      }

      setIsUpdating(false);
    }, DEBOUNCE_MS);

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [html]);

  return (
    <div
      className={`relative mx-auto overflow-hidden rounded-2xl border border-slate-700/80 bg-black shadow-2xl shadow-black/60 ${
        aspectRatio === '9:16'
          ? 'aspect-[9/16] max-h-[68vh] w-auto max-w-full'
          : 'aspect-video w-full'
      }`}
    >
      <div ref={hostRef} className="h-full w-full" />

      {isUpdating && (
        <div className="pointer-events-none absolute top-2.5 right-2.5 flex items-center gap-1.5 rounded-full border border-orange-500/40 bg-slate-950/85 px-2.5 py-1 text-[10px] font-bold text-orange-300 backdrop-blur">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-orange-400" />
          Atualizando...
        </div>
      )}
    </div>
  );
}
