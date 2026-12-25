import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { HyperframesPreviewPlayer } from '../components/studio/HyperframesPreviewPlayer';
import {
  QuickProductionBar,
  type QuickProductionSelection,
  type QuickProductionStepId,
  type QuickProductionStepState,
} from '../components/studio/QuickProductionBar';
import {
  RedditVideoCanvas,
  type RedditVideoCanvasHandle,
} from '../components/studio/RedditVideoCanvas';
import {
  ThumbnailPreviewCanvas,
  type ThumbnailPreviewCanvasHandle,
} from '../components/studio/ThumbnailPreviewCanvas';
import { ThumbnailStudioPanel } from '../components/studio/ThumbnailStudioPanel';
import {
  ACCENT_COLOR_OPTIONS,
  DURATION_OPTIONS,
  GEMINI_VOICE_OPTIONS,
  GSAP_ANIMATION_OPTIONS,
  loadCustomExternalBgPresets,
  PHASE_LABELS,
  PROCEDURAL_BACKGROUND_PRESETS,
  removeCustomExternalBgPreset,
  SAMPLE_REDDIT_POST,
  SAMPLE_STUDIO_SCRIPT,
  SAMPLE_THUMBNAIL_CONCEPTS,
  saveCustomExternalBgPreset,
  TENSION_OPTIONS,
} from '../constants/backgroundPresets';
import { useCanvasVideoExporter } from '../hooks/useCanvasVideoExporter';
import { useHyperframesRenderer } from '../hooks/useHyperframesRenderer';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { api } from '../services/api';
import type {
  AspectRatio,
  BackgroundConfig,
  CustomExternalBgPreset,
  DeleteProjectResponse,
  GeneratedStudioScript,
  GeneratedThumbnailConceptsResponse,
  GenerateThumbnailConceptsRequest,
  GenerateThumbnailImageRequest,
  GsapAnimationStyle,
  HyperframesQuality,
  ProceduralPresetId,
  RedditCardTheme,
  RedditStoryItem,
  SavedVideoProject,
  SaveVideoProjectRequest,
  ScriptLanguage,
  ScriptPhase,
  StudioScriptSegment,
  StudioVoiceName,
  TargetDuration,
  TensionLevel,
  ThumbnailConceptVariant,
  ThumbnailModelTier,
  ThumbnailVisualSettings,
  VideoRenderEngine,
  VisualReadingMode,
} from '../types/studio.types';
import {
  buildHyperframesHtml,
  buildHyperframesProjectJson,
  exportHyperframesZip,
  resolveHyperframesAudioFilename,
  resolveHyperframesBackgroundFilename,
} from '../utils/hyperframesBuilder';
import {
  buildTimedTimeline,
  computeFallbackTotalDuration,
  formatClock,
  formatCompactCount,
  getTimelineSnapshot,
} from '../utils/timelineSync';

interface VideoStudioProps {
  incomingPost: RedditStoryItem | null;
  onIncomingPostConsumed?: () => void;
}

type StudioLeftTab = 'script' | 'narration' | 'visual' | 'thumbnail' | 'drafts';
type StudioPreviewMode = 'video' | 'thumbnail';
type NarrationSourceMode = 'ai_tts' | 'user_mic';

const INITIAL_QUICK_STEPS: QuickProductionStepState[] = [
  { id: 'script', label: 'Roteiro IA', status: 'idle' },
  { id: 'concepts', label: '3 Conceitos Thumb', status: 'idle' },
  { id: 'tts', label: 'Voz Gemini TTS', status: 'idle' },
  { id: 'backdrop', label: 'Arte IA Thumb', status: 'idle' },
];

function createSegmentId(): string {
  return `seg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function normalizeHex6(raw: string): string {
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return '#FF4500';
}

function sanitizeThumbnailVariants(
  variants: ThumbnailConceptVariant[],
): ThumbnailConceptVariant[] {
  return variants.slice(0, 3).map((variant, idx) => {
    const headline = variant.headline.trim().slice(0, 160) || 'História do Reddit';
    const highlightWord = variant.highlightWord.trim().slice(0, 40);
    const badgeText = variant.badgeText.trim().slice(0, 36);
    const rawSubtext = variant.subtext.trim().slice(0, 120);
    const rawPrompt = variant.imagePrompt.trim().slice(0, 1200);
    return {
      ...variant,
      id: (variant.id || `thumb-${idx + 1}`).slice(0, 40),
      angleLabel: (variant.angleLabel || 'Sugestão').slice(0, 60),
      headline,
      highlightWord,
      badgeText,
      subtext: rawSubtext || 'Confira o desfecho completo no vídeo.',
      imagePrompt:
        rawPrompt.length >= 10
          ? rawPrompt
          : 'Minimalist atmospheric blurred background scene matching the story context, soft depth of field bokeh, subtle moody lighting, no text, no letters, no watermarks.',
      recommendedAccentHex: normalizeHex6(variant.recommendedAccentHex),
    };
  });
}

function buildSegmentsSummary(segments: StudioScriptSegment[]): string {
  const joined = segments
    .map((seg) => `${PHASE_LABELS[seg.phase]}: ${seg.displayText.trim()}`)
    .filter(Boolean)
    .join(' | ')
    .slice(0, 3000);
  return joined || 'História viral do Reddit com gancho forte e reviravolta final.';
}

export function VideoStudio({ incomingPost, onIncomingPostConsumed }: VideoStudioProps) {
  const [leftTab, setLeftTab] = useState<StudioLeftTab>('script');
  const [previewMode, setPreviewMode] = useState<StudioPreviewMode>('video');

  // Estado da história / post de origem
  const [postSubreddit, setPostSubreddit] = useState<string>(SAMPLE_REDDIT_POST.subreddit);
  const [postAuthor, setPostAuthor] = useState<string>(SAMPLE_REDDIT_POST.author);
  const [postTitle, setPostTitle] = useState<string>(SAMPLE_REDDIT_POST.title);
  const [postSelftext, setPostSelftext] = useState<string>(SAMPLE_REDDIT_POST.selftext);
  const [postUps, setPostUps] = useState<number>(SAMPLE_REDDIT_POST.ups);
  const [postComments, setPostComments] = useState<number>(SAMPLE_REDDIT_POST.num_comments);
  const [postTopComments, setPostTopComments] = useState(SAMPLE_REDDIT_POST.top_comments);

  // Opções de geração
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [targetDuration, setTargetDuration] = useState<TargetDuration>('short_60');
  const [tensionLevel, setTensionLevel] = useState<TensionLevel>('high_suspense');
  const [language, setLanguage] = useState<ScriptLanguage>('pt-BR');

  // Roteiro ativo
  const [script, setScript] = useState<GeneratedStudioScript>(SAMPLE_STUDIO_SCRIPT);
  const [activeProjectId, setActiveProjectId] = useState<string | undefined>(undefined);
  const [generatingScript, setGeneratingScript] = useState(false);
  const [scriptError, setScriptError] = useState('');
  const [scriptSuccess, setScriptSuccess] = useState('');

  // Visual & Background
  const [renderEngine, setRenderEngine] = useState<VideoRenderEngine>('hyperframes');
  const [gsapStyle, setGsapStyle] = useState<GsapAnimationStyle>('pop_dynamic');
  const [hyperframesQuality, setHyperframesQuality] = useState<HyperframesQuality>('standard');
  const [localBackgroundFile, setLocalBackgroundFile] = useState<File | null>(null);
  const [zipExporting, setZipExporting] = useState(false);
  const [zipError, setZipError] = useState('');
  const [hyperframesPreviewError, setHyperframesPreviewError] = useState('');
  const zipObjectUrlRef = useRef<string | null>(null);
  const zipRevokeTimerRef = useRef<number | null>(null);

  const [visualMode, setVisualMode] = useState<VisualReadingMode>('hook_card_captions');
  const [cardTheme, setCardTheme] = useState<RedditCardTheme>('dark');
  const [accentColor, setAccentColor] = useState<string>(ACCENT_COLOR_OPTIONS[0].hex);
  const [background, setBackground] = useState<BackgroundConfig>({
    type: 'procedural',
    proceduralPreset: 'minecraft_blocks',
    dimOverlay: 0.42,
  });
  const [externalBgUrlInput, setExternalBgUrlInput] = useState('');
  const [externalBgLabelInput, setExternalBgLabelInput] = useState('');
  const [customBgPresets, setCustomBgPresets] = useState<CustomExternalBgPreset[]>(() =>
    loadCustomExternalBgPresets(),
  );
  const [corsWarning, setCorsWarning] = useState('');
  const localVideoObjectUrlRef = useRef<string | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);

  // Narração (AI TTS vs Microfone)
  const [narrationMode, setNarrationMode] = useState<NarrationSourceMode>('ai_tts');
  const [voiceName, setVoiceName] = useState<StudioVoiceName>(SAMPLE_STUDIO_SCRIPT.suggestedVoice);
  const [modelTier, setModelTier] = useState<'flash' | 'flash-lite'>('flash');
  const [generatingTts, setGeneratingTts] = useState(false);
  const [ttsError, setTtsError] = useState('');
  const [ttsSuccess, setTtsSuccess] = useState('');
  const [ttsAudioBlob, setTtsAudioBlob] = useState<Blob | null>(null);
  const [ttsAudioUrl, setTtsAudioUrl] = useState<string | null>(null);
  const [audioDurationSec, setAudioDurationSec] = useState<number>(0);
  const ttsAudioUrlRef = useRef<string | null>(null);

  const voiceRecorder = useVoiceRecorder();

  // Rascunhos (CRUD)
  const [drafts, setDrafts] = useState<SavedVideoProject[]>([]);
  const [loadingDrafts, setLoadingDrafts] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftsError, setDraftsError] = useState('');
  const [draftsNotice, setDraftsNotice] = useState('');
  const [draftsLoadedOnce, setDraftsLoadedOnce] = useState(false);

  // Preview Playback
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const canvasHandleRef = useRef<RedditVideoCanvasHandle | null>(null);
  const thumbnailCanvasHandleRef = useRef<ThumbnailPreviewCanvasHandle | null>(null);
  const playRafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);

  // Thumbnails Dinâmicas
  const [thumbnailVariants, setThumbnailVariants] = useState<ThumbnailConceptVariant[]>(
    SAMPLE_THUMBNAIL_CONCEPTS,
  );
  const [activeThumbnailVariantId, setActiveThumbnailVariantId] = useState<string>(
    SAMPLE_THUMBNAIL_CONCEPTS[0].id,
  );
  const [thumbnailSettings, setThumbnailSettings] = useState<ThumbnailVisualSettings>({
    aspectRatio: '9:16',
    backdropMode: 'video_frame',
    blurPx: 16,
    dimOverlay: 0.38,
    showMetrics: true,
    accentColor: ACCENT_COLOR_OPTIONS[0].hex,
    cardTheme: 'dark',
  });
  const [thumbnailModelTier, setThumbnailModelTier] = useState<ThumbnailModelTier>('balanced');
  const [generatingThumbConcepts, setGeneratingThumbConcepts] = useState(false);
  const [generatingThumbImage, setGeneratingThumbImage] = useState(false);
  const [thumbConceptsError, setThumbConceptsError] = useState('');
  const [thumbConceptsSuccess, setThumbConceptsSuccess] = useState('');
  const [thumbImageError, setThumbImageError] = useState('');
  const [thumbImageSuccess, setThumbImageSuccess] = useState('');
  const [aiThumbnailBackdropUrl, setAiThumbnailBackdropUrl] = useState<string | null>(null);
  const [videoFrameBackdropDataUrl, setVideoFrameBackdropDataUrl] = useState<string | null>(null);
  const [customThumbnailBackdropUrl, setCustomThumbnailBackdropUrl] = useState<string | null>(null);
  const [customThumbnailLabel, setCustomThumbnailLabel] = useState<string>('');
  const aiThumbnailBackdropUrlRef = useRef<string | null>(null);
  const customThumbnailBackdropUrlRef = useRef<string | null>(null);
  const autoFrameCaptureSuppressedRef = useRef<boolean>(false);

  // Produção Rápida (1 Clique)
  const [quickSelection, setQuickSelection] = useState<QuickProductionSelection>({
    script: true,
    concepts: true,
    tts: true,
    backdrop: true,
  });
  const [quickSteps, setQuickSteps] = useState<QuickProductionStepState[]>(INITIAL_QUICK_STEPS);
  const [quickRunning, setQuickRunning] = useState(false);

  // Exportadores (HyperFrames & Fallback Canvas)
  const exporter = useCanvasVideoExporter();
  const hyperframes = useHyperframesRenderer();

  // Áudio ativo conforme modo escolhido (ou fallback para o outro se só um existir)
  const activeAudioBlob = useMemo<Blob | null>(() => {
    if (narrationMode === 'user_mic' && voiceRecorder.audioBlob) return voiceRecorder.audioBlob;
    if (narrationMode === 'ai_tts' && ttsAudioBlob) return ttsAudioBlob;
    return ttsAudioBlob ?? voiceRecorder.audioBlob;
  }, [narrationMode, ttsAudioBlob, voiceRecorder.audioBlob]);

  const activeAudioUrl = useMemo<string | null>(() => {
    if (narrationMode === 'user_mic' && voiceRecorder.audioUrl) return voiceRecorder.audioUrl;
    if (narrationMode === 'ai_tts' && ttsAudioUrl) return ttsAudioUrl;
    return ttsAudioUrl ?? voiceRecorder.audioUrl;
  }, [narrationMode, ttsAudioUrl, voiceRecorder.audioUrl]);

  const fallbackDurationSec = useMemo(
    () => computeFallbackTotalDuration(script.segments),
    [script.segments],
  );

  const totalDurationSec = useMemo(() => {
    if (activeAudioUrl && audioDurationSec > 0.2) {
      return audioDurationSec;
    }
    return fallbackDurationSec;
  }, [activeAudioUrl, audioDurationSec, fallbackDurationSec]);

  const timedSegments = useMemo(
    () => buildTimedTimeline(script.segments, totalDurationSec),
    [script.segments, totalDurationSec],
  );

  const hyperframesPreviewHtml = useMemo(
    () =>
      buildHyperframesHtml({
        aspectRatio,
        script,
        timedSegments,
        totalDurationSec,
        visualMode,
        cardTheme,
        accentColor,
        gsapStyle,
        background,
        audioSrc: activeAudioUrl,
        backgroundVideoSrc:
          background.type !== 'procedural' ? (background.videoUrl ?? null) : null,
      }),
    [
      accentColor,
      activeAudioUrl,
      aspectRatio,
      background,
      cardTheme,
      gsapStyle,
      script,
      timedSegments,
      totalDurationSec,
      visualMode,
    ],
  );

  const snapshot = useMemo(
    () => getTimelineSnapshot(timedSegments, currentTimeSec, 6),
    [timedSegments, currentTimeSec],
  );

  const activeThumbnailVariant = useMemo<ThumbnailConceptVariant>(
    () =>
      thumbnailVariants.find((item) => item.id === activeThumbnailVariantId) ??
      thumbnailVariants[0] ??
      SAMPLE_THUMBNAIL_CONCEPTS[0],
    [activeThumbnailVariantId, thumbnailVariants],
  );

  const activeThumbnailBackdrop = useMemo<{ src: string | null; label: string }>(() => {
    if (thumbnailSettings.backdropMode === 'video_frame' && videoFrameBackdropDataUrl) {
      return { src: videoFrameBackdropDataUrl, label: 'Frame limpo do vídeo' };
    }
    if (thumbnailSettings.backdropMode === 'custom_image' && customThumbnailBackdropUrl) {
      return {
        src: customThumbnailBackdropUrl,
        label: customThumbnailLabel || 'Imagem local enviada',
      };
    }
    if (thumbnailSettings.backdropMode === 'ai_art' && aiThumbnailBackdropUrl) {
      return { src: aiThumbnailBackdropUrl, label: 'Arte IA gerada' };
    }
    if (aiThumbnailBackdropUrl) {
      return { src: aiThumbnailBackdropUrl, label: 'Arte IA gerada' };
    }
    if (videoFrameBackdropDataUrl) {
      return { src: videoFrameBackdropDataUrl, label: 'Frame limpo do vídeo' };
    }
    if (customThumbnailBackdropUrl) {
      return {
        src: customThumbnailBackdropUrl,
        label: customThumbnailLabel || 'Imagem local enviada',
      };
    }
    return { src: null, label: '' };
  }, [
    aiThumbnailBackdropUrl,
    customThumbnailBackdropUrl,
    customThumbnailLabel,
    thumbnailSettings.backdropMode,
    videoFrameBackdropDataUrl,
  ]);

  const activeTensionLabel = useMemo(
    () => TENSION_OPTIONS.find((opt) => opt.id === tensionLevel)?.label ?? tensionLevel,
    [tensionLevel],
  );

  const thumbnailRedditMeta = useMemo(
    () => ({
      subreddit: script.redditCard.subreddit || postSubreddit || 'r/stories',
      author: script.redditCard.author || postAuthor || 'u/anonimo',
      upsLabel: script.redditCard.upsLabel || formatCompactCount(postUps),
      commentsLabel: script.redditCard.commentsLabel || formatCompactCount(postComments),
    }),
    [
      postAuthor,
      postComments,
      postSubreddit,
      postUps,
      script.redditCard.author,
      script.redditCard.commentsLabel,
      script.redditCard.subreddit,
      script.redditCard.upsLabel,
    ],
  );

  // Sincroniza aspectRatio da thumbnail sempre que o formato do vídeo mudar
  useEffect(() => {
    setThumbnailSettings((prev) =>
      prev.aspectRatio === aspectRatio ? prev : { ...prev, aspectRatio },
    );
  }, [aspectRatio]);

  // Libera nova auto-captura ao trocar background ou proporção da thumbnail
  useEffect(() => {
    autoFrameCaptureSuppressedRef.current = false;
    setVideoFrameBackdropDataUrl(null);
  }, [
    background.proceduralPreset,
    background.type,
    background.videoUrl,
    thumbnailSettings.aspectRatio,
  ]);

  // Auto-captura inteligente do frame limpo do vídeo ao abrir aba ou preview de thumbnail
  useEffect(() => {
    const isThumbnailActive = leftTab === 'thumbnail' || previewMode === 'thumbnail';
    if (!isThumbnailActive) return;
    if (videoFrameBackdropDataUrl || autoFrameCaptureSuppressedRef.current) return;

    const rafId = window.requestAnimationFrame(() => {
      const dataUrl = canvasHandleRef.current?.captureBackgroundFrameDataUrl(
        thumbnailSettings.aspectRatio,
      );
      if (dataUrl) {
        setVideoFrameBackdropDataUrl(dataUrl);
      }
    });

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [
    leftTab,
    previewMode,
    thumbnailSettings.aspectRatio,
    videoFrameBackdropDataUrl,
  ]);

  // Cleanup de ObjectURLs ao desmontar
  useEffect(() => {
    return () => {
      if (ttsAudioUrlRef.current) {
        URL.revokeObjectURL(ttsAudioUrlRef.current);
        ttsAudioUrlRef.current = null;
      }
      if (localVideoObjectUrlRef.current) {
        URL.revokeObjectURL(localVideoObjectUrlRef.current);
        localVideoObjectUrlRef.current = null;
      }
      if (aiThumbnailBackdropUrlRef.current) {
        URL.revokeObjectURL(aiThumbnailBackdropUrlRef.current);
        aiThumbnailBackdropUrlRef.current = null;
      }
      if (customThumbnailBackdropUrlRef.current) {
        URL.revokeObjectURL(customThumbnailBackdropUrlRef.current);
        customThumbnailBackdropUrlRef.current = null;
      }
      if (zipRevokeTimerRef.current !== null) {
        window.clearTimeout(zipRevokeTimerRef.current);
        zipRevokeTimerRef.current = null;
      }
      if (zipObjectUrlRef.current) {
        URL.revokeObjectURL(zipObjectUrlRef.current);
        zipObjectUrlRef.current = null;
      }
    };
  }, []);

  // Recebe post enviado da aba RedditManager
  useEffect(() => {
    if (!incomingPost) return;
    setPostSubreddit(incomingPost.subreddit || 'r/reddit');
    setPostAuthor(incomingPost.author || 'u/anonimo');
    setPostTitle(incomingPost.title || '');
    setPostSelftext(incomingPost.selftext || '');
    setPostUps(incomingPost.ups || 0);
    setPostComments(incomingPost.num_comments || 0);
    setPostTopComments(incomingPost.top_comments);
    setActiveProjectId(undefined);
    setScriptSuccess(
      `História "${incomingPost.title.slice(0, 60)}${incomingPost.title.length > 60 ? '...' : ''}" importada do Reddit! Clique em "Gerar Roteiro Viral com IA".`,
    );
    setScriptError('');
    setLeftTab('script');
    setPreviewMode('video');
    onIncomingPostConsumed?.();
  }, [incomingPost, onIncomingPostConsumed]);

  // Reseta duração de áudio se trocar o áudio ativo
  useEffect(() => {
    if (!activeAudioUrl) {
      setAudioDurationSec(0);
    }
  }, [activeAudioUrl]);

  // Loop de playback (sincronizado ao <audio> ou relógio simulado)
  useEffect(() => {
    if (!isPlaying) {
      if (playRafRef.current !== null) {
        cancelAnimationFrame(playRafRef.current);
        playRafRef.current = null;
      }
      return;
    }

    const audioEl = previewAudioRef.current;
    if (activeAudioUrl && audioEl) {
      audioEl.currentTime = currentTimeSec >= totalDurationSec - 0.1 ? 0 : currentTimeSec;
      void audioEl.play().catch(() => {
        setIsPlaying(false);
      });

      const syncFromAudio = () => {
        if (!audioEl) return;
        const t = audioEl.currentTime;
        setCurrentTimeSec(t);
        if (audioEl.ended || (totalDurationSec > 0 && t >= totalDurationSec)) {
          setIsPlaying(false);
          setCurrentTimeSec(totalDurationSec);
          return;
        }
        playRafRef.current = requestAnimationFrame(syncFromAudio);
      };
      playRafRef.current = requestAnimationFrame(syncFromAudio);

      return () => {
        if (playRafRef.current !== null) {
          cancelAnimationFrame(playRafRef.current);
          playRafRef.current = null;
        }
        audioEl.pause();
      };
    }

    // Relógio simulado (sem áudio carregado)
    lastFrameTimeRef.current = performance.now();
    const tick = (now: number) => {
      const deltaSec = Math.max(0, (now - lastFrameTimeRef.current) / 1000);
      lastFrameTimeRef.current = now;
      setCurrentTimeSec((prev) => {
        const next = prev + deltaSec;
        if (next >= totalDurationSec) {
          setIsPlaying(false);
          return totalDurationSec;
        }
        return next;
      });
      playRafRef.current = requestAnimationFrame(tick);
    };
    playRafRef.current = requestAnimationFrame(tick);

    return () => {
      if (playRafRef.current !== null) {
        cancelAnimationFrame(playRafRef.current);
        playRafRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, activeAudioUrl, totalDurationSec]);

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      if (!prev && currentTimeSec >= totalDurationSec - 0.08) {
        setCurrentTimeSec(0);
      }
      return !prev;
    });
  }, [currentTimeSec, totalDurationSec]);

  const handleScrub = useCallback((nextTime: number) => {
    const clamped = Math.max(0, Math.min(totalDurationSec, nextTime));
    setCurrentTimeSec(clamped);
    if (previewAudioRef.current && activeAudioUrl) {
      try {
        previewAudioRef.current.currentTime = clamped;
      } catch {
        // Ignora se ainda carregando metadata.
      }
    }
  }, [activeAudioUrl, totalDurationSec]);

  function handleSwitchLeftTab(tab: StudioLeftTab) {
    setLeftTab(tab);
    if (tab === 'thumbnail') {
      setPreviewMode('thumbnail');
    } else if (previewMode === 'thumbnail') {
      setPreviewMode('video');
    }
  }

  function handleLoadSampleStory() {
    setPostSubreddit(SAMPLE_REDDIT_POST.subreddit);
    setPostAuthor(SAMPLE_REDDIT_POST.author);
    setPostTitle(SAMPLE_REDDIT_POST.title);
    setPostSelftext(SAMPLE_REDDIT_POST.selftext);
    setPostUps(SAMPLE_REDDIT_POST.ups);
    setPostComments(SAMPLE_REDDIT_POST.num_comments);
    setPostTopComments(SAMPLE_REDDIT_POST.top_comments);
    setScript(SAMPLE_STUDIO_SCRIPT);
    setThumbnailVariants(SAMPLE_THUMBNAIL_CONCEPTS);
    setActiveThumbnailVariantId(SAMPLE_THUMBNAIL_CONCEPTS[0].id);
    setThumbnailSettings((prev) => ({
      ...prev,
      accentColor: SAMPLE_THUMBNAIL_CONCEPTS[0].recommendedAccentHex,
    }));
    setVoiceName(SAMPLE_STUDIO_SCRIPT.suggestedVoice);
    setActiveProjectId(undefined);
    setCurrentTimeSec(0);
    setIsPlaying(false);
    setScriptError('');
    setScriptSuccess('História e roteiro de exemplo carregados! Aperte Play para testar.');
  }

  const requestGeneratedScript = useCallback(async (): Promise<GeneratedStudioScript> => {
    if (!postTitle.trim()) {
      throw new Error('Informe ao menos o título da história antes de gerar o roteiro.');
    }

    const sanitizedComments = postTopComments
      ?.filter((c) => c.author.trim().length > 0 && c.body.trim().length > 0)
      .slice(0, 5)
      .map((c) => ({
        author: c.author.trim().slice(0, 120),
        body: c.body.trim().slice(0, 800),
        ups: Math.max(0, Math.floor(c.ups || 0)),
      }));

    const generated = await api.post<GeneratedStudioScript>('/studio/generate-script', {
      post: {
        subreddit: (postSubreddit.trim() || 'r/stories').slice(0, 100),
        title: postTitle.trim().slice(0, 400),
        author: (postAuthor.trim() || 'u/anonimo').slice(0, 120),
        ups: Math.max(0, Math.floor(postUps || 0)),
        num_comments: Math.max(0, Math.floor(postComments || 0)),
        selftext: postSelftext.trim() ? postSelftext.trim().slice(0, 12000) : undefined,
        top_comments: sanitizedComments && sanitizedComments.length > 0 ? sanitizedComments : undefined,
      },
      options: {
        aspectRatio,
        targetDuration,
        tensionLevel,
        language,
      },
    });

    setScript((prev) => ({
      ...generated,
      thumbnailConcepts: prev.thumbnailConcepts ?? thumbnailVariants,
    }));
    setVoiceName(generated.suggestedVoice);
    setCurrentTimeSec(0);
    setIsPlaying(false);
    setScriptSuccess(
      `Roteiro gerado (${generated.segments.length} segmentos) com voz sugerida: ${generated.suggestedVoice}.`,
    );
    return generated;
  }, [
    aspectRatio,
    language,
    postAuthor,
    postComments,
    postSelftext,
    postSubreddit,
    postTitle,
    postTopComments,
    postUps,
    targetDuration,
    tensionLevel,
    thumbnailVariants,
  ]);

  async function handleGenerateScript() {
    setGeneratingScript(true);
    setScriptError('');
    setScriptSuccess('');

    try {
      await requestGeneratedScript();
    } catch (err: unknown) {
      setScriptError(
        err instanceof Error ? err.message : 'Não foi possível gerar o roteiro via IA.',
      );
    } finally {
      setGeneratingScript(false);
    }
  }

  function handleUpdateSegment(
    id: string,
    patch: Partial<Pick<StudioScriptSegment, 'phase' | 'displayText' | 'ttsTranscript' | 'estimatedDurationSec'>>,
  ) {
    setScript((prev) => {
      const updatedSegments = prev.segments.map((seg) =>
        seg.id === id ? { ...seg, ...patch } : seg,
      );
      const firstSeg = updatedSegments[0];
      return {
        ...prev,
        segments: updatedSegments,
        redditCard:
          firstSeg && patch.displayText !== undefined && prev.segments[0]?.id === id
            ? { ...prev.redditCard, hookTitle: firstSeg.displayText }
            : prev.redditCard,
      };
    });
  }

  function handleAddSegment() {
    setScript((prev) => {
      if (prev.segments.length >= 12) return prev;
      return {
        ...prev,
        segments: [
          ...prev.segments,
          {
            id: createSegmentId(),
            phase: 'tension',
            displayText: 'Novo bloco de narração para manter a tensão alta...',
            ttsTranscript: 'Novo bloco de narração para manter a tensão alta...',
            estimatedDurationSec: 6,
          },
        ],
      };
    });
  }

  function handleRemoveSegment(id: string) {
    setScript((prev) => {
      if (prev.segments.length <= 1) return prev;
      return {
        ...prev,
        segments: prev.segments.filter((s) => s.id !== id),
      };
    });
  }

  const requestGeneratedTts = useCallback(
    async (targetScript: GeneratedStudioScript, targetVoice: StudioVoiceName): Promise<void> => {
      const fullTranscript = targetScript.segments
        .map((s) => s.ttsTranscript.trim() || s.displayText.trim())
        .filter(Boolean)
        .join(' ');

      if (!fullTranscript) {
        throw new Error('O roteiro está vazio. Adicione texto antes de gerar a voz.');
      }

      if (fullTranscript.length > 6000) {
        throw new Error(
          `O roteiro tem ${fullTranscript.length} caracteres (máximo permitido: 6000). Encurte alguns blocos antes de gerar a voz.`,
        );
      }

      const blob = await api.postBlob('/studio/tts', {
        transcript: fullTranscript,
        voice: targetVoice,
        style: targetScript.ttsStyleInstruction.trim().slice(0, 300) || undefined,
        modelTier,
      });

      if (ttsAudioUrlRef.current) {
        URL.revokeObjectURL(ttsAudioUrlRef.current);
      }
      const url = URL.createObjectURL(blob);
      ttsAudioUrlRef.current = url;
      setTtsAudioBlob(blob);
      setTtsAudioUrl(url);
      setNarrationMode('ai_tts');
      setCurrentTimeSec(0);
      setIsPlaying(false);
      setTtsSuccess(`Narração gerada com sucesso (${targetVoice} • ${modelTier}).`);
    },
    [modelTier],
  );

  async function handleGenerateTts() {
    setGeneratingTts(true);
    setTtsError('');
    setTtsSuccess('');

    try {
      await requestGeneratedTts(script, voiceName);
    } catch (err: unknown) {
      setTtsError(
        err instanceof Error ? err.message : 'Erro ao gerar áudio TTS com o Gemini.',
      );
    } finally {
      setGeneratingTts(false);
    }
  }

  const requestThumbnailConcepts = useCallback(
    async (sourceScript: GeneratedStudioScript): Promise<ThumbnailConceptVariant[]> => {
      const titleValue = (
        sourceScript.title.trim() ||
        postTitle.trim() ||
        'História Viral do Reddit'
      ).slice(0, 200);
      const subredditValue = (
        sourceScript.redditCard.subreddit.trim() ||
        postSubreddit.trim() ||
        'r/stories'
      ).slice(0, 100);
      const authorValue = (
        sourceScript.redditCard.author.trim() ||
        postAuthor.trim() ||
        'u/anonimo'
      ).slice(0, 120);
      const hookTitleValue = (
        sourceScript.redditCard.hookTitle.trim() ||
        postTitle.trim() ||
        titleValue
      ).slice(0, 400);

      const payload: GenerateThumbnailConceptsRequest = {
        context: {
          title: titleValue,
          subreddit: subredditValue,
          author: authorValue,
          upsLabel: (sourceScript.redditCard.upsLabel || formatCompactCount(postUps)).slice(0, 40),
          commentsLabel: (
            sourceScript.redditCard.commentsLabel || formatCompactCount(postComments)
          ).slice(0, 40),
          hookTitle: hookTitleValue,
          archetype: sourceScript.archetype,
          tensionLevel,
          aspectRatio: thumbnailSettings.aspectRatio,
          language,
          accentColor: thumbnailSettings.accentColor.slice(0, 20),
          cardTheme: thumbnailSettings.cardTheme,
          segmentsSummary: buildSegmentsSummary(sourceScript.segments),
        },
      };

      const response = await api.post<GeneratedThumbnailConceptsResponse>(
        '/studio/generate-thumbnail-concepts',
        payload,
      );

      if (!Array.isArray(response.variants) || response.variants.length === 0) {
        throw new Error('A IA não retornou variações válidas de thumbnail.');
      }

      const sanitized = sanitizeThumbnailVariants(response.variants);
      setThumbnailVariants(sanitized);
      setActiveThumbnailVariantId(sanitized[0].id);
      setThumbnailSettings((prev) => ({
        ...prev,
        accentColor: sanitized[0].recommendedAccentHex,
      }));
      setScript((prev) => ({
        ...prev,
        thumbnailConcepts: sanitized,
      }));
      setThumbConceptsSuccess(
        `${sanitized.length} variações dinâmicas (A/B/C) geradas com sucesso!`,
      );
      return sanitized;
    },
    [
      language,
      postAuthor,
      postComments,
      postSubreddit,
      postTitle,
      postUps,
      tensionLevel,
      thumbnailSettings.accentColor,
      thumbnailSettings.aspectRatio,
      thumbnailSettings.cardTheme,
    ],
  );

  async function handleGenerateThumbnailConcepts() {
    setGeneratingThumbConcepts(true);
    setThumbConceptsError('');
    setThumbConceptsSuccess('');

    try {
      await requestThumbnailConcepts(script);
    } catch (err: unknown) {
      setThumbConceptsError(
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar os conceitos de thumbnail.',
      );
    } finally {
      setGeneratingThumbConcepts(false);
    }
  }

  const requestThumbnailAiImage = useCallback(
    async (
      promptText: string,
      targetRatio: AspectRatio,
      tier: ThumbnailModelTier,
    ): Promise<void> => {
      const sanitizedPrompt = promptText.trim().slice(0, 1200);
      if (sanitizedPrompt.length < 10) {
        throw new Error(
          'O prompt visual deve ter pelo menos 10 caracteres antes de gerar a arte IA.',
        );
      }

      const payload: GenerateThumbnailImageRequest = {
        prompt: sanitizedPrompt,
        aspectRatio: targetRatio,
        modelTier: tier,
      };

      const blob = await api.postBlob('/studio/generate-thumbnail-image', payload);
      if (aiThumbnailBackdropUrlRef.current) {
        URL.revokeObjectURL(aiThumbnailBackdropUrlRef.current);
      }
      const objectUrl = URL.createObjectURL(blob);
      aiThumbnailBackdropUrlRef.current = objectUrl;
      setAiThumbnailBackdropUrl(objectUrl);
      setThumbnailSettings((prev) => ({
        ...prev,
        backdropMode: 'ai_art',
      }));
      setThumbImageSuccess(
        `Arte de fundo IA gerada (${tier === 'balanced' ? 'Balanced' : 'Fast'} • ${targetRatio}).`,
      );
    },
    [],
  );

  async function handleGenerateThumbnailImage() {
    setGeneratingThumbImage(true);
    setThumbImageError('');
    setThumbImageSuccess('');

    try {
      await requestThumbnailAiImage(
        activeThumbnailVariant.imagePrompt,
        thumbnailSettings.aspectRatio,
        thumbnailModelTier,
      );
    } catch (err: unknown) {
      setThumbImageError(
        err instanceof Error ? err.message : 'Erro ao gerar arte de fundo IA.',
      );
    } finally {
      setGeneratingThumbImage(false);
    }
  }

  function handleSelectThumbnailVariant(variantId: string) {
    setActiveThumbnailVariantId(variantId);
    const chosen = thumbnailVariants.find((v) => v.id === variantId);
    if (chosen) {
      setThumbnailSettings((prev) => ({
        ...prev,
        accentColor: chosen.recommendedAccentHex,
      }));
    }
  }

  function handleUpdateThumbnailVariant(
    variantId: string,
    patch: Partial<
      Pick<
        ThumbnailConceptVariant,
        'headline' | 'highlightWord' | 'badgeText' | 'subtext' | 'layoutPreset' | 'imagePrompt'
      >
    >,
  ) {
    setThumbnailVariants((prev) => {
      const updated = prev.map((item) =>
        item.id === variantId ? { ...item, ...patch } : item,
      );
      setScript((prevScript) => ({
        ...prevScript,
        thumbnailConcepts: updated,
      }));
      return updated;
    });
  }

  function handleUpdateThumbnailSettings(patch: Partial<ThumbnailVisualSettings>) {
    setThumbnailSettings((prev) => ({ ...prev, ...patch }));
  }

  function handleCaptureVideoFrameForThumbnail() {
    setThumbImageError('');
    setThumbImageSuccess('');

    const handle = canvasHandleRef.current;
    if (!handle) {
      setThumbImageError('O canvas de vídeo ainda não está pronto para captura.');
      return;
    }

    const dataUrl = handle.captureBackgroundFrameDataUrl(thumbnailSettings.aspectRatio);
    if (!dataUrl) {
      setThumbImageError('Não foi possível capturar o frame atual do background.');
      return;
    }

    autoFrameCaptureSuppressedRef.current = false;
    setVideoFrameBackdropDataUrl(dataUrl);
    setThumbnailSettings((prev) => ({
      ...prev,
      backdropMode: 'video_frame',
    }));
    setPreviewMode('thumbnail');
    setThumbImageSuccess('Frame limpo do vídeo aplicado em blur no fundo da thumbnail!');
  }

  function handleUploadCustomThumbnailImage(file: File) {
    setThumbImageError('');
    setThumbImageSuccess('');

    if (customThumbnailBackdropUrlRef.current) {
      URL.revokeObjectURL(customThumbnailBackdropUrlRef.current);
    }
    const objectUrl = URL.createObjectURL(file);
    customThumbnailBackdropUrlRef.current = objectUrl;
    setCustomThumbnailBackdropUrl(objectUrl);
    setCustomThumbnailLabel(file.name);
    setThumbnailSettings((prev) => ({
      ...prev,
      backdropMode: 'custom_image',
    }));
    setThumbImageSuccess(`Imagem local "${file.name}" aplicada como fundo.`);
  }

  function handleClearThumbnailBackdrop() {
    setThumbImageError('');
    setThumbImageSuccess('');
    autoFrameCaptureSuppressedRef.current = true;

    if (aiThumbnailBackdropUrlRef.current) {
      URL.revokeObjectURL(aiThumbnailBackdropUrlRef.current);
      aiThumbnailBackdropUrlRef.current = null;
    }
    if (customThumbnailBackdropUrlRef.current) {
      URL.revokeObjectURL(customThumbnailBackdropUrlRef.current);
      customThumbnailBackdropUrlRef.current = null;
    }
    setAiThumbnailBackdropUrl(null);
    setCustomThumbnailBackdropUrl(null);
    setCustomThumbnailLabel('');
    setVideoFrameBackdropDataUrl(null);
  }

  function handleDownloadThumbnail(format: 'png' | 'jpeg') {
    setThumbImageError('');
    const baseName = `${script.redditCard.subreddit || 'reddit'}-${activeThumbnailVariant.angle}`;
    thumbnailCanvasHandleRef.current?.downloadThumbnail(format, baseName);
  }

  function handleToggleQuickStep(stepId: QuickProductionStepId) {
    setQuickSelection((prev) => ({
      ...prev,
      [stepId]: !prev[stepId],
    }));
  }

  async function handleRunQuickProduction() {
    if (quickRunning) return;

    setQuickRunning(true);
    setScriptError('');
    setTtsError('');
    setThumbConceptsError('');
    setThumbImageError('');

    const updateStep = (
      id: QuickProductionStepId,
      status: QuickProductionStepState['status'],
      errorMessage?: string,
    ) => {
      setQuickSteps((prev) =>
        prev.map((step) => (step.id === id ? { ...step, status, errorMessage } : step)),
      );
    };

    setQuickSteps(
      INITIAL_QUICK_STEPS.map((step) => ({
        ...step,
        status: 'idle',
        errorMessage: undefined,
      })),
    );

    let workingScript: GeneratedStudioScript = script;
    let workingVoice: StudioVoiceName = voiceName;
    let workingVariant: ThumbnailConceptVariant = activeThumbnailVariant;

    try {
      // 1. Roteiro IA
      if (quickSelection.script) {
        updateStep('script', 'running');
        setGeneratingScript(true);
        try {
          const generated = await requestGeneratedScript();
          workingScript = generated;
          workingVoice = generated.suggestedVoice;
          updateStep('script', 'done');
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Falha ao gerar roteiro.';
          setScriptError(msg);
          updateStep('script', 'error', msg);
        } finally {
          setGeneratingScript(false);
        }
      }

      // 2. 3 Conceitos de Thumbnail
      if (quickSelection.concepts) {
        updateStep('concepts', 'running');
        setGeneratingThumbConcepts(true);
        try {
          const variants = await requestThumbnailConcepts(workingScript);
          if (variants[0]) {
            workingVariant = variants[0];
          }
          updateStep('concepts', 'done');
        } catch (err: unknown) {
          const msg =
            err instanceof Error ? err.message : 'Falha ao gerar conceitos de thumbnail.';
          setThumbConceptsError(msg);
          updateStep('concepts', 'error', msg);
        } finally {
          setGeneratingThumbConcepts(false);
        }
      }

      // 3. Voz Gemini TTS
      if (quickSelection.tts) {
        updateStep('tts', 'running');
        setGeneratingTts(true);
        try {
          await requestGeneratedTts(workingScript, workingVoice);
          updateStep('tts', 'done');
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Falha ao gerar voz TTS.';
          setTtsError(msg);
          updateStep('tts', 'error', msg);
        } finally {
          setGeneratingTts(false);
        }
      }

      // 4. Arte de Fundo IA
      if (quickSelection.backdrop) {
        updateStep('backdrop', 'running');
        setGeneratingThumbImage(true);
        try {
          await requestThumbnailAiImage(
            workingVariant.imagePrompt,
            thumbnailSettings.aspectRatio,
            thumbnailModelTier,
          );
          updateStep('backdrop', 'done');
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Falha ao gerar arte de fundo IA.';
          setThumbImageError(msg);
          updateStep('backdrop', 'error', msg);
        } finally {
          setGeneratingThumbImage(false);
        }
      }
    } finally {
      setQuickRunning(false);
    }
  }

  function handleClearTtsAudio() {
    if (ttsAudioUrlRef.current) {
      URL.revokeObjectURL(ttsAudioUrlRef.current);
      ttsAudioUrlRef.current = null;
    }
    setTtsAudioBlob(null);
    setTtsAudioUrl(null);
    setAudioDurationSec(0);
    setTtsSuccess('');
    setTtsError('');
  }

  function handleSelectProceduralPreset(preset: ProceduralPresetId) {
    setCorsWarning('');
    setLocalBackgroundFile(null);
    setBackground((prev) => ({
      ...prev,
      type: 'procedural',
      proceduralPreset: preset,
    }));
  }

  function handleLocalBackgroundUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (localVideoObjectUrlRef.current) {
      URL.revokeObjectURL(localVideoObjectUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    localVideoObjectUrlRef.current = url;
    setLocalBackgroundFile(file);
    setCorsWarning('');
    setBackground((prev) => ({
      ...prev,
      type: 'local_file',
      videoUrl: url,
      videoLabel: file.name,
    }));
    event.target.value = '';
  }

  function handleSaveExternalBgPreset() {
    const url = externalBgUrlInput.trim();
    if (!url) return;
    const updated = saveCustomExternalBgPreset(externalBgLabelInput || 'Loop Externo', url);
    setCustomBgPresets(updated);
    setLocalBackgroundFile(null);
    setCorsWarning('');
    setBackground((prev) => ({
      ...prev,
      type: 'external_url',
      videoUrl: url,
      videoLabel: externalBgLabelInput.trim() || 'Loop Externo',
    }));
    setExternalBgLabelInput('');
    setExternalBgUrlInput('');
  }

  function handleRemoveExternalPreset(id: string) {
    setCustomBgPresets(removeCustomExternalBgPreset(id));
  }

  const handleCorsFallback = useCallback(() => {
    setCorsWarning(
      'Este vídeo externo bloqueou leitura CORS no Canvas. Ativando automaticamente o background procedural seguro para manter o preview e a exportação funcionando.',
    );
  }, []);

  const loadDrafts = useCallback(async () => {
    setLoadingDrafts(true);
    setDraftsError('');
    try {
      const list = await api.get<SavedVideoProject[]>('/studio/projects');
      setDrafts(list);
      setDraftsLoadedOnce(true);
    } catch (err: unknown) {
      setDraftsError(
        err instanceof Error
          ? `${err.message} (verifique se a migration do banco foi aplicada).`
          : 'Não foi possível carregar os rascunhos salvos.',
      );
    } finally {
      setLoadingDrafts(false);
    }
  }, []);

  useEffect(() => {
    if (leftTab === 'drafts' && !draftsLoadedOnce && !loadingDrafts) {
      void loadDrafts();
    }
  }, [draftsLoadedOnce, leftTab, loadDrafts, loadingDrafts]);

  async function handleSaveDraft() {
    setSavingDraft(true);
    setDraftsError('');
    setDraftsNotice('');

    const normalizedScript: GeneratedStudioScript = {
      ...script,
      title: (script.title.trim() || postTitle.trim() || 'Projeto sem título').slice(0, 200),
      ttsStyleInstruction: script.ttsStyleInstruction.slice(0, 300),
      redditCard: {
        ...script.redditCard,
        subreddit: (script.redditCard.subreddit || postSubreddit || 'r/stories').slice(0, 100),
        author: (script.redditCard.author.trim() || postAuthor.trim() || 'u/anonimo').slice(0, 120),
        upsLabel: (script.redditCard.upsLabel.trim() || '0').slice(0, 30),
        commentsLabel: (script.redditCard.commentsLabel.trim() || '0').slice(0, 30),
        hookTitle: (
          script.redditCard.hookTitle.trim() ||
          postTitle.trim() ||
          'História viral do Reddit'
        ).slice(0, 300),
      },
      segments: script.segments.slice(0, 12).map((seg) => ({
        ...seg,
        displayText: seg.displayText.slice(0, 2500),
        ttsTranscript: seg.ttsTranscript.slice(0, 3000),
      })),
      thumbnailConcepts: sanitizeThumbnailVariants(thumbnailVariants),
    };

    const payload: SaveVideoProjectRequest = {
      ...(activeProjectId ? { id: activeProjectId } : {}),
      title: normalizedScript.title,
      subreddit: normalizedScript.redditCard.subreddit,
      aspectRatio,
      visualMode,
      voiceName,
      scriptData: normalizedScript,
    };

    try {
      const saved = await api.post<SavedVideoProject>('/studio/projects', payload);
      setActiveProjectId(saved.id);
      setDrafts((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)]);
      setDraftsNotice(`Rascunho "${saved.title}" salvo com sucesso!`);
    } catch (err: unknown) {
      setDraftsError(
        err instanceof Error
          ? `${err.message} (se o banco ainda não estiver migrado, execute as migrations Prisma).`
          : 'Falha ao salvar rascunho no servidor.',
      );
    } finally {
      setSavingDraft(false);
    }
  }

  function handleOpenDraft(project: SavedVideoProject) {
    const restoredConcepts =
      Array.isArray(project.scriptData.thumbnailConcepts) &&
      project.scriptData.thumbnailConcepts.length > 0
        ? sanitizeThumbnailVariants(project.scriptData.thumbnailConcepts)
        : SAMPLE_THUMBNAIL_CONCEPTS;

    setActiveProjectId(project.id);
    setScript({
      ...project.scriptData,
      thumbnailConcepts: restoredConcepts,
    });
    setThumbnailVariants(restoredConcepts);
    setActiveThumbnailVariantId(restoredConcepts[0].id);
    setThumbnailSettings((prev) => ({
      ...prev,
      aspectRatio: project.aspectRatio,
      accentColor: restoredConcepts[0].recommendedAccentHex,
    }));
    setAspectRatio(project.aspectRatio);
    setVisualMode(project.visualMode);
    setVoiceName(project.voiceName);
    setPostSubreddit(project.subreddit);
    setPostAuthor(project.scriptData.redditCard.author || 'u/anonimo');
    setPostTitle(project.scriptData.redditCard.hookTitle || project.title);
    setPostSelftext('');
    setPostTopComments(undefined);
    setCurrentTimeSec(0);
    setIsPlaying(false);
    setDraftsNotice(`Rascunho "${project.title}" aberto no editor.`);
    setLeftTab('script');
    setPreviewMode('video');
  }

  async function handleDeleteDraft(id: string) {
    setDraftsError('');
    setDraftsNotice('');
    try {
      await api.delete<DeleteProjectResponse>(`/studio/projects/${id}`);
      setDrafts((prev) => prev.filter((item) => item.id !== id));
      if (activeProjectId === id) {
        setActiveProjectId(undefined);
      }
      setDraftsNotice('Rascunho excluído.');
    } catch (err: unknown) {
      setDraftsError(
        err instanceof Error ? err.message : 'Não foi possível excluir o rascunho.',
      );
    }
  }

  const handleHyperframesPreviewError = useCallback((message: string) => {
    setHyperframesPreviewError(message);
  }, []);

  async function handleStartHyperframesRender() {
    setIsPlaying(false);
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    setZipError('');

    const audioFilename = activeAudioBlob
      ? resolveHyperframesAudioFilename(activeAudioBlob)
      : undefined;
    const attachedBgFile = background.type === 'local_file' ? localBackgroundFile : null;
    const bgFilename = attachedBgFile
      ? resolveHyperframesBackgroundFilename(attachedBgFile)
      : undefined;

    const renderHtml = buildHyperframesHtml({
      aspectRatio,
      script,
      timedSegments,
      totalDurationSec,
      visualMode,
      cardTheme,
      accentColor,
      gsapStyle,
      background,
      audioSrc: audioFilename ? `assets/${audioFilename}` : null,
      backgroundVideoSrc: bgFilename
        ? `assets/${bgFilename}`
        : background.type === 'external_url'
          ? (background.videoUrl ?? null)
          : null,
    });

    await hyperframes.startHyperframesRender({
      html: renderHtml,
      hyperframesJson: buildHyperframesProjectJson(),
      fps: 30,
      quality: hyperframesQuality,
      format: 'mp4',
      audioBlob: activeAudioBlob,
      audioFilename,
      backgroundVideoFile: attachedBgFile,
      backgroundFilename: bgFilename,
    });
  }

  async function handleDownloadHyperframesZip() {
    if (zipExporting) return;
    setZipExporting(true);
    setZipError('');

    try {
      const audioFilename = activeAudioBlob
        ? resolveHyperframesAudioFilename(activeAudioBlob)
        : undefined;
      const attachedBgFile = background.type === 'local_file' ? localBackgroundFile : null;
      const bgFilename = attachedBgFile
        ? resolveHyperframesBackgroundFilename(attachedBgFile)
        : undefined;

      const zipBlob = await exportHyperframesZip({
        aspectRatio,
        script,
        timedSegments,
        totalDurationSec,
        visualMode,
        cardTheme,
        accentColor,
        gsapStyle,
        background,
        audioBlob: activeAudioBlob,
        audioFilename,
        backgroundVideoFile: attachedBgFile,
        backgroundFilename: bgFilename,
      });

      if (zipRevokeTimerRef.current !== null) {
        window.clearTimeout(zipRevokeTimerRef.current);
        zipRevokeTimerRef.current = null;
      }
      if (zipObjectUrlRef.current) {
        URL.revokeObjectURL(zipObjectUrlRef.current);
      }

      const url = URL.createObjectURL(zipBlob);
      zipObjectUrlRef.current = url;

      const safeSub = (script.redditCard.subreddit || 'reddit').replace(/[^\w-]/g, '_');
      const link = document.createElement('a');
      link.href = url;
      link.download = `hyperframes-${safeSub}-${aspectRatio.replace(':', 'x')}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      zipRevokeTimerRef.current = window.setTimeout(() => {
        zipRevokeTimerRef.current = null;
        if (zipObjectUrlRef.current === url) {
          URL.revokeObjectURL(url);
          zipObjectUrlRef.current = null;
        }
      }, 2000);
    } catch (err: unknown) {
      setZipError(
        err instanceof Error
          ? err.message
          : 'Não foi possível empacotar o projeto HyperFrames (.zip).',
      );
    } finally {
      setZipExporting(false);
    }
  }

  async function handleStartVideoExport() {
    setIsPlaying(false);
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }

    await exporter.startExport({
      aspectRatio,
      script,
      totalDurationSec,
      visualMode,
      cardTheme,
      accentColor,
      background,
      audioBlob: activeAudioBlob,
      backgroundVideoEl: canvasHandleRef.current?.getVideoElement() ?? null,
      onCorsFallback: handleCorsFallback,
    });
  }

  const activePhaseLabel = snapshot.activeSegment
    ? PHASE_LABELS[snapshot.activeSegment.phase]
    : 'Gancho';
  const progressPercent = Math.max(0, Math.min(100, snapshot.progress * 100));

  return (
    <div className="space-y-5">
      {/* Barra de Produção Rápida (1 Clique) */}
      <QuickProductionBar
        selection={quickSelection}
        onToggleStep={handleToggleQuickStep}
        steps={quickSteps}
        isRunning={quickRunning}
        onRun={() => void handleRunQuickProduction()}
        activeSummary={{
          subreddit: postSubreddit || script.redditCard.subreddit,
          aspectRatio,
          tensionLabel: activeTensionLabel,
          language,
          tensionLevel,
        }}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.22fr)_minmax(340px,0.86fr)]">
        {/* COLUNA ESQUERDA: Configuração em 5 abas */}
        <section className="space-y-4">
          {/* Barra de Abas do Studio */}
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-800 bg-slate-900/90 p-1.5 sm:grid-cols-5">
            {(
              [
                { id: 'script', label: '1. Roteiro' },
                { id: 'narration', label: '2. Narração' },
                { id: 'visual', label: '3. Visual' },
                { id: 'thumbnail', label: '4. Thumbnail' },
                { id: 'drafts', label: '5. Rascunhos' },
              ] as Array<{ id: StudioLeftTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSwitchLeftTab(tab.id)}
                className={`cursor-pointer rounded-xl px-2.5 py-2.5 text-xs font-bold transition sm:text-sm ${
                  leftTab === tab.id
                    ? 'bg-orange-600 text-white shadow-lg shadow-orange-950/50'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

        {/* ABA 1: ROTEIRO & TENSÃO */}
        {leftTab === 'script' && (
          <div className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-xl shadow-black/25">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-white">História de Origem &amp; IA</h2>
                <p className="text-xs text-slate-400">
                  Cole um post do Reddit, importe da aba Curadoria ou teste com o exemplo viral.
                </p>
              </div>
              <button
                type="button"
                onClick={handleLoadSampleStory}
                className="cursor-pointer rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-amber-300 transition hover:border-amber-500/60 hover:bg-slate-700"
              >
                ✨ Carregar História de Exemplo
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-300">Subreddit</span>
                <input
                  type="text"
                  value={postSubreddit}
                  onChange={(e) => {
                    const value = e.target.value;
                    setPostSubreddit(value);
                    setScript((prev) => ({
                      ...prev,
                      redditCard: { ...prev.redditCard, subreddit: value },
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-orange-500"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-300">Autor</span>
                <input
                  type="text"
                  value={postAuthor}
                  onChange={(e) => {
                    const value = e.target.value;
                    setPostAuthor(value);
                    setScript((prev) => ({
                      ...prev,
                      redditCard: { ...prev.redditCard, author: value },
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-orange-500"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-300">Título do Post</span>
              <input
                type="text"
                value={postTitle}
                onChange={(e) => {
                  const value = e.target.value;
                  setPostTitle(value);
                  setScript((prev) => ({
                    ...prev,
                    redditCard: { ...prev.redditCard, hookTitle: value },
                  }));
                }}
                placeholder="Ex: Descobri que meu vizinho..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-orange-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="flex items-center justify-between text-xs font-semibold text-slate-300">
                <span>Texto da História (selftext)</span>
                <span className="font-normal text-slate-500">
                  ▲ {formatCompactCount(postUps)} • 💬 {formatCompactCount(postComments)}
                </span>
              </span>
              <textarea
                rows={4}
                value={postSelftext}
                onChange={(e) => setPostSelftext(e.target.value)}
                placeholder="Cole o relato completo para a IA adaptar em roteiro de retenção..."
                className="w-full resize-y rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm leading-relaxed text-slate-200 outline-none focus:border-orange-500"
              />
            </label>

            {/* Controles de geração */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                  Formato
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['9:16', '16:9'] as AspectRatio[]).map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => setAspectRatio(ratio)}
                      className={`cursor-pointer rounded-lg py-2 text-xs font-bold transition ${
                        aspectRatio === ratio
                          ? 'bg-orange-600 text-white'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {ratio}
                    </button>
                  ))}
                </div>
              </div>

              <label className="space-y-1.5">
                <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                  Duração Alvo
                </span>
                <select
                  value={targetDuration}
                  onChange={(e) => setTargetDuration(e.target.value as TargetDuration)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-semibold text-slate-100 outline-none focus:border-orange-500"
                >
                  {DURATION_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} — {opt.hint}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                  Nível de Tensão
                </span>
                <select
                  value={tensionLevel}
                  onChange={(e) => setTensionLevel(e.target.value as TensionLevel)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-semibold text-slate-100 outline-none focus:border-orange-500"
                >
                  {TENSION_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1.5">
                <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                  Idioma
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'pt-BR', label: 'PT-BR' },
                      { id: 'en-US', label: 'EN-US' },
                    ] as Array<{ id: ScriptLanguage; label: string }>
                  ).map((lang) => (
                    <button
                      key={lang.id}
                      type="button"
                      onClick={() => setLanguage(lang.id)}
                      className={`cursor-pointer rounded-lg py-2 text-xs font-bold transition ${
                        language === lang.id
                          ? 'bg-cyan-600 text-white'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={generatingScript}
              onClick={handleGenerateScript}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 px-5 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-orange-950/50 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {generatingScript ? 'Gerando roteiro viral com Gemini...' : '⚡ Gerar Roteiro Viral com IA'}
            </button>

            {scriptError && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-300">
                {scriptError}
              </div>
            )}
            {scriptSuccess && !scriptError && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-300">
                {scriptSuccess}
              </div>
            )}

            {/* Editor Inline dos Segmentos */}
            <div className="space-y-3 border-t border-slate-800 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Segmentos do Roteiro ({script.segments.length})
                  </h3>
                  <p className="text-xs text-slate-400">
                    Edite texto na tela e transcrição TTS com pausas dramáticas (`...`, `!`).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={script.segments.length >= 12}
                  onClick={handleAddSegment}
                  className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  + Adicionar Segmento ({script.segments.length}/12)
                </button>
              </div>

              <div className="space-y-3">
                {script.segments.map((seg, idx) => (
                  <div
                    key={seg.id}
                    className={`rounded-xl border p-3.5 transition ${
                      snapshot.activeSegmentIndex === idx
                        ? 'border-orange-500/60 bg-slate-950/90'
                        : 'border-slate-800 bg-slate-950/50'
                    }`}
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-300">
                          #{idx + 1}
                        </span>
                        <select
                          value={seg.phase}
                          onChange={(e) =>
                            handleUpdateSegment(seg.id, { phase: e.target.value as ScriptPhase })
                          }
                          className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-semibold text-orange-300 outline-none focus:border-orange-500"
                        >
                          {(Object.keys(PHASE_LABELS) as ScriptPhase[]).map((phaseKey) => (
                            <option key={phaseKey} value={phaseKey}>
                              {PHASE_LABELS[phaseKey]}
                            </option>
                          ))}
                        </select>
                        <label className="flex items-center gap-1 text-[11px] text-slate-400">
                          <span>Dur(s):</span>
                          <input
                            type="number"
                            min={1}
                            max={60}
                            step={0.5}
                            value={seg.estimatedDurationSec}
                            onChange={(e) =>
                              handleUpdateSegment(seg.id, {
                                estimatedDurationSec: Math.max(1, Number(e.target.value) || 4),
                              })
                            }
                            className="w-14 rounded-md border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-xs text-slate-100 outline-none focus:border-orange-500"
                          />
                        </label>
                      </div>
                      <button
                        type="button"
                        disabled={script.segments.length <= 1}
                        onClick={() => handleRemoveSegment(seg.id)}
                        className="cursor-pointer rounded-md px-2 py-1 text-xs font-semibold text-slate-400 transition hover:bg-red-500/15 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Remover
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
                      <label className="space-y-1">
                        <span className="text-[11px] font-semibold text-slate-400">
                          Texto na Tela (Card / Legenda)
                        </span>
                        <textarea
                          rows={2}
                          value={seg.displayText}
                          onChange={(e) =>
                            handleUpdateSegment(seg.id, { displayText: e.target.value })
                          }
                          className="w-full resize-y rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-2 text-xs leading-relaxed text-slate-100 outline-none focus:border-orange-500"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-semibold text-slate-400">
                          Transcrição TTS (Pausas / Emoção)
                        </span>
                        <textarea
                          rows={2}
                          value={seg.ttsTranscript}
                          onChange={(e) =>
                            handleUpdateSegment(seg.id, { ttsTranscript: e.target.value })
                          }
                          className="w-full resize-y rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-2 text-xs leading-relaxed text-cyan-100 outline-none focus:border-cyan-500"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ABA 2: NARRAÇÃO */}
        {leftTab === 'narration' && (
          <div className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-xl shadow-black/25">
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-slate-950 p-1">
              <button
                type="button"
                onClick={() => setNarrationMode('ai_tts')}
                className={`cursor-pointer rounded-lg px-4 py-2.5 text-sm font-bold transition ${
                  narrationMode === 'ai_tts'
                    ? 'bg-gradient-to-r from-orange-600 to-amber-500 text-white shadow'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                🤖 IA (Gemini 3.8 TTS)
              </button>
              <button
                type="button"
                onClick={() => setNarrationMode('user_mic')}
                className={`cursor-pointer rounded-lg px-4 py-2.5 text-sm font-bold transition ${
                  narrationMode === 'user_mic'
                    ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                🎙️ Gravar Minha Voz
              </button>
            </div>

            {narrationMode === 'ai_tts' ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-white">Síntese de Voz Dramática</h2>
                    <p className="text-xs text-slate-400">
                      Escolha a voz e instrua o tom narrativo para prender nos primeiros 3s.
                    </p>
                  </div>
                  <div className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 p-1">
                    {(['flash', 'flash-lite'] as const).map((tier) => (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setModelTier(tier)}
                        className={`cursor-pointer rounded-md px-3 py-1 text-xs font-bold transition ${
                          modelTier === tier
                            ? 'bg-slate-700 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {tier === 'flash' ? 'Flash' : 'Flash-Lite'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {GEMINI_VOICE_OPTIONS.map((v) => (
                    <button
                      key={v.name}
                      type="button"
                      onClick={() => setVoiceName(v.name)}
                      className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                        voiceName === v.name
                          ? 'border-orange-500 bg-orange-500/10 ring-1 ring-orange-500/40'
                          : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-white">{v.label}</span>
                        <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                          {v.genderLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-400">{v.profile}</p>
                      <p className="mt-1 text-[11px] font-medium text-orange-400">
                        Ideal: {v.recommendedFor}
                      </p>
                    </button>
                  ))}
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-300">
                    Direção de Interpretação / Estilo TTS
                  </span>
                  <textarea
                    rows={2}
                    maxLength={300}
                    value={script.ttsStyleInstruction}
                    onChange={(e) =>
                      setScript((prev) => ({ ...prev, ttsStyleInstruction: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 outline-none focus:border-orange-500"
                  />
                </label>

                <button
                  type="button"
                  disabled={generatingTts}
                  onClick={handleGenerateTts}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-5 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-orange-950/50 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {generatingTts
                    ? 'Sintetizando voz com Gemini TTS...'
                    : `🔊 Gerar Voz com Tensão (${voiceName})`}
                </button>

                {ttsError && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-300">
                    {ttsError}
                  </div>
                )}
                {ttsSuccess && !ttsError && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-300">
                    {ttsSuccess}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-white">Gravação com Teleprompter</h2>
                    <p className="text-xs text-slate-400">
                      Grave sua própria narração lendo o roteiro sincronizado abaixo.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {voiceRecorder.state === 'recording' && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/20 px-3 py-1 text-xs font-bold text-red-300 ring-1 ring-red-500/40">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                        REC {formatClock(voiceRecorder.elapsedSec)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <select
                      value={voiceRecorder.selectedDeviceId}
                      onChange={(e) => voiceRecorder.setSelectedDeviceId(e.target.value)}
                      disabled={voiceRecorder.state === 'recording'}
                      className="min-w-[180px] flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 outline-none focus:border-cyan-500 disabled:opacity-60"
                    >
                      {voiceRecorder.devices.length === 0 ? (
                        <option value="">Microfone padrão do sistema</option>
                      ) : (
                        voiceRecorder.devices.map((dev) => (
                          <option key={dev.deviceId} value={dev.deviceId}>
                            {dev.label}
                          </option>
                        ))
                      )}
                    </select>

                    {voiceRecorder.state !== 'recording' ? (
                      <button
                        type="button"
                        disabled={voiceRecorder.state === 'requesting'}
                        onClick={() => void voiceRecorder.startRecording()}
                        className="cursor-pointer rounded-xl bg-red-600 px-5 py-2 text-xs font-bold text-white shadow transition hover:bg-red-500 disabled:opacity-60"
                      >
                        {voiceRecorder.state === 'requesting'
                          ? 'Solicitando microfone...'
                          : '● Iniciar Gravação'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={voiceRecorder.stopRecording}
                        className="cursor-pointer rounded-xl bg-slate-100 px-5 py-2 text-xs font-bold text-slate-950 shadow transition hover:bg-white"
                      >
                        ■ Parar Gravação
                      </button>
                    )}

                    {voiceRecorder.audioUrl && voiceRecorder.state !== 'recording' && (
                      <button
                        type="button"
                        onClick={voiceRecorder.resetRecording}
                        className="cursor-pointer rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                      >
                        Descartar
                      </button>
                    )}
                  </div>

                  {/* Medidor de nível de áudio */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>Nível de entrada</span>
                      <span>{Math.round(voiceRecorder.audioLevel * 100)}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-red-500 transition-[width] duration-75"
                        style={{ width: `${Math.round(voiceRecorder.audioLevel * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {voiceRecorder.errorMessage && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-300">
                    {voiceRecorder.errorMessage}
                  </div>
                )}

                {/* Teleprompter limpo */}
                <div className="space-y-3 rounded-2xl border border-slate-700/80 bg-slate-950 p-5">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="text-xs font-bold tracking-wider text-cyan-400 uppercase">
                      Teleprompter
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Leia no ritmo das pausas
                    </span>
                  </div>
                  <div className="max-h-72 space-y-4 overflow-y-auto pr-2">
                    {script.segments.map((seg, idx) => (
                      <div key={seg.id} className="space-y-1">
                        <span className="text-[10px] font-bold tracking-wider text-orange-400 uppercase">
                          {idx + 1}. {PHASE_LABELS[seg.phase]}
                        </span>
                        <p className="text-base leading-relaxed font-medium text-slate-100">
                          {seg.ttsTranscript || seg.displayText}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Player de áudio ativo */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-200">
                  {activeAudioUrl
                    ? `Áudio Ativo (${narrationMode === 'user_mic' && voiceRecorder.audioUrl ? 'Sua Voz' : `Gemini TTS • ${voiceName}`})`
                    : 'Nenhum áudio gerado/gravado ainda'}
                </span>
                <div className="flex items-center gap-2">
                  {activeAudioUrl && (
                    <a
                      href={activeAudioUrl}
                      download={`narracao-${script.redditCard.subreddit.replace(/[^\w-]/g, '_')}.${narrationMode === 'user_mic' ? 'webm' : 'wav'}`}
                      className="rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-slate-800"
                    >
                      ⬇ Baixar Áudio
                    </a>
                  )}
                  {ttsAudioUrl && narrationMode === 'ai_tts' && (
                    <button
                      type="button"
                      onClick={handleClearTtsAudio}
                      className="cursor-pointer rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-400 hover:bg-slate-800 hover:text-red-300"
                    >
                      Limpar TTS
                    </button>
                  )}
                </div>
              </div>

              {activeAudioUrl ? (
                <audio
                  ref={previewAudioRef}
                  src={activeAudioUrl}
                  controls
                  onLoadedMetadata={(e) => {
                    const dur = e.currentTarget.duration;
                    if (Number.isFinite(dur) && dur > 0) {
                      setAudioDurationSec(dur);
                    }
                  }}
                  onEnded={() => setIsPlaying(false)}
                  className="w-full"
                />
              ) : (
                <p className="text-xs text-slate-500">
                  Sem áudio, o preview funciona com relógio simulado ({formatClock(fallbackDurationSec)}).
                </p>
              )}
            </div>
          </div>
        )}

        {/* ABA 3: BACKGROUND & VISUAL */}
        {leftTab === 'visual' && (
          <div className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-xl shadow-black/25">
            {/* Modo visual */}
            <div className="space-y-2.5">
              <h2 className="text-base font-bold text-white">Modo de Leitura Visual</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setVisualMode('hook_card_captions')}
                  className={`cursor-pointer rounded-xl border p-4 text-left transition ${
                    visualMode === 'hook_card_captions'
                      ? 'border-orange-500 bg-orange-500/10 ring-1 ring-orange-500/40'
                      : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                  }`}
                >
                  <p className="text-sm font-bold text-white">
                    Card no Gancho + Palavra por Palavra
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Mostra o card do Reddit no início e depois legendas virais gigantes sincronizadas.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setVisualMode('reading_in_card')}
                  className={`cursor-pointer rounded-xl border p-4 text-left transition ${
                    visualMode === 'reading_in_card'
                      ? 'border-orange-500 bg-orange-500/10 ring-1 ring-orange-500/40'
                      : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                  }`}
                >
                  <p className="text-sm font-bold text-white">Leitura Dentro do Card</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Mantém o card do Reddit fixo com auto-scroll suave e destaque palavra por palavra.
                  </p>
                </button>
              </div>
            </div>

            {/* Estilo de Animação GSAP (HyperFrames) */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-white">
                  Estilo de Animação GSAP (HyperFrames)
                </h2>
                <span className="rounded-full bg-orange-500/15 px-2.5 py-0.5 text-[10px] font-bold text-orange-300">
                  ⚡ Motor HTML + GSAP
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {GSAP_ANIMATION_OPTIONS.map((opt) => {
                  const isActive = gsapStyle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setGsapStyle(opt.id)}
                      className={`cursor-pointer rounded-xl border p-3.5 text-left transition ${
                        isActive
                          ? 'border-orange-500 bg-orange-500/10 ring-1 ring-orange-500/40'
                          : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">{opt.name}</span>
                        <span className="shrink-0 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-orange-300">
                          {opt.badge}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[11px] leading-snug text-slate-400">
                        {opt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tema do Card & Cor de Destaque */}
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4 sm:grid-cols-2">
              <div className="space-y-2">
                <span className="text-xs font-bold tracking-wider text-slate-400 uppercase">
                  Tema do Card Reddit
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'dark', label: '🌙 Dark (#111318)' },
                      { id: 'light', label: '☀️ Light (#FFFFFF)' },
                    ] as Array<{ id: RedditCardTheme; label: string }>
                  ).map((theme) => (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => setCardTheme(theme.id)}
                      className={`cursor-pointer rounded-lg py-2 text-xs font-bold transition ${
                        cardTheme === theme.id
                          ? 'bg-orange-600 text-white'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {theme.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-bold tracking-wider text-slate-400 uppercase">
                  Cor de Destaque (Palavra Ativa)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {ACCENT_COLOR_OPTIONS.map((color) => (
                    <button
                      key={color.hex}
                      type="button"
                      onClick={() => setAccentColor(color.hex)}
                      title={color.label}
                      className={`cursor-pointer rounded-lg border px-2.5 py-2 text-[11px] font-bold transition ${
                        accentColor === color.hex
                          ? 'border-white bg-slate-800 text-white ring-2 ring-white/40'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <span
                        className={`mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle ${color.dotClass}`}
                      />
                      {color.label.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Escurecimento */}
            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-slate-300">Escurecimento do Background</span>
                <span className="font-mono text-orange-400">
                  {Math.round(background.dimOverlay * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={15}
                max={80}
                value={Math.round(background.dimOverlay * 100)}
                onChange={(e) =>
                  setBackground((prev) => ({
                    ...prev,
                    dimOverlay: Number(e.target.value) / 100,
                  }))
                }
                className="w-full cursor-pointer accent-orange-500"
              />
            </div>

            {/* Loops Procedurais */}
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-white">
                Loops Procedurais Offline (Zero CORS)
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {PROCEDURAL_BACKGROUND_PRESETS.map((preset) => {
                  const isActive =
                    background.type === 'procedural' && background.proceduralPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectProceduralPreset(preset.id)}
                      className={`cursor-pointer overflow-hidden rounded-xl border text-left transition ${
                        isActive
                          ? 'border-orange-500 ring-2 ring-orange-500/40'
                          : 'border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className={`bg-gradient-to-br ${preset.accentGradient} p-3`}>
                        <span className="inline-block rounded-full bg-black/40 px-2 py-0.5 text-[10px] font-bold text-white">
                          {preset.badge}
                        </span>
                        <p className="mt-2 text-xs font-bold text-white">{preset.name}</p>
                        <p className="mt-1 text-[11px] leading-snug text-slate-300">
                          {preset.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Upload de Vídeo Local */}
            <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">Vídeo Local (.mp4 / .webm)</h3>
                  <p className="text-xs text-slate-400">
                    Use seu próprio gameplay satisfatório sem depender de internet ou CORS.
                  </p>
                </div>
                <input
                  ref={bgFileInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/*"
                  onChange={handleLocalBackgroundUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => bgFileInputRef.current?.click()}
                  className="cursor-pointer rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700"
                >
                  📁 Enviar Vídeo Local
                </button>
              </div>
              {background.type === 'local_file' && background.videoLabel && (
                <p className="text-xs font-medium text-emerald-400">
                  Ativo: {background.videoLabel}
                </p>
              )}
            </div>

            {/* URL Externa & Presets */}
            <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div>
                <h3 className="text-sm font-bold text-white">
                  URL Externa (.mp4 / .webm) &amp; Presets Salvos
                </h3>
                <p className="text-xs text-slate-400">
                  Salvos localmente em <code className="text-slate-300">localStorage</code>. URLs
                  sem header CORS caem suavemente para o procedural na exportação.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.6fr_auto]">
                <input
                  type="text"
                  placeholder="Nome do preset"
                  value={externalBgLabelInput}
                  onChange={(e) => setExternalBgLabelInput(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 outline-none focus:border-orange-500"
                />
                <input
                  type="url"
                  placeholder="https://exemplo.com/parkour.mp4"
                  value={externalBgUrlInput}
                  onChange={(e) => setExternalBgUrlInput(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 outline-none focus:border-orange-500"
                />
                <button
                  type="button"
                  onClick={handleSaveExternalBgPreset}
                  className="cursor-pointer rounded-lg bg-slate-800 px-3 py-2 text-xs font-bold text-orange-300 hover:bg-slate-700"
                >
                  Salvar &amp; Usar
                </button>
              </div>

              {customBgPresets.length > 0 && (
                <div className="space-y-1.5">
                  {customBgPresets.map((preset) => (
                    <div
                      key={preset.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setCorsWarning('');
                          setLocalBackgroundFile(null);
                          setBackground((prev) => ({
                            ...prev,
                            type: 'external_url',
                            videoUrl: preset.url,
                            videoLabel: preset.label,
                          }));
                        }}
                        className="min-w-0 flex-1 cursor-pointer text-left"
                      >
                        <p className="truncate text-xs font-bold text-slate-100">{preset.label}</p>
                        <p className="truncate text-[11px] text-slate-500">{preset.url}</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveExternalPreset(preset.id)}
                        className="cursor-pointer rounded px-2 py-1 text-xs text-slate-500 hover:bg-red-500/15 hover:text-red-300"
                      >
                        Remover
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ABA 4: THUMBNAIL */}
        {leftTab === 'thumbnail' && (
          <ThumbnailStudioPanel
            inheritedFilters={{
              subreddit: script.redditCard.subreddit || postSubreddit,
              archetype: script.archetype,
              tensionLabel: activeTensionLabel,
              language,
            }}
            defaultPostTitle={script.redditCard.hookTitle || postTitle}
            variants={thumbnailVariants}
            activeVariantId={activeThumbnailVariant.id}
            onSelectVariant={handleSelectThumbnailVariant}
            onUpdateVariant={handleUpdateThumbnailVariant}
            settings={thumbnailSettings}
            onUpdateSettings={handleUpdateThumbnailSettings}
            modelTier={thumbnailModelTier}
            onChangeModelTier={setThumbnailModelTier}
            generatingConcepts={generatingThumbConcepts}
            generatingImage={generatingThumbImage}
            conceptsError={thumbConceptsError}
            conceptsSuccess={thumbConceptsSuccess}
            imageError={thumbImageError}
            imageSuccess={thumbImageSuccess}
            hasActiveBackdrop={Boolean(activeThumbnailBackdrop.src)}
            activeBackdropLabel={activeThumbnailBackdrop.label}
            onGenerateConcepts={() => void handleGenerateThumbnailConcepts()}
            onGenerateAiImage={() => void handleGenerateThumbnailImage()}
            onCaptureVideoFrame={handleCaptureVideoFrameForThumbnail}
            onUploadCustomImage={handleUploadCustomThumbnailImage}
            onClearBackdrop={handleClearThumbnailBackdrop}
            onDownload={handleDownloadThumbnail}
          />
        )}

        {/* ABA 5: RASCUNHOS */}
        {leftTab === 'drafts' && (
          <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-xl shadow-black/25">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">Rascunhos do Studio</h2>
                <p className="text-xs text-slate-400">
                  Salve seu roteiro, formato e voz escolhida para retomar depois.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={loadingDrafts}
                  onClick={() => void loadDrafts()}
                  className="cursor-pointer rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-60"
                >
                  {loadingDrafts ? 'Atualizando...' : '↻ Atualizar'}
                </button>
                <button
                  type="button"
                  disabled={savingDraft}
                  onClick={() => void handleSaveDraft()}
                  className="cursor-pointer rounded-xl bg-orange-600 px-4 py-2 text-xs font-bold text-white shadow hover:bg-orange-500 disabled:opacity-60"
                >
                  {savingDraft
                    ? 'Salvando...'
                    : activeProjectId
                      ? '💾 Atualizar Rascunho'
                      : '💾 Salvar Rascunho'}
                </button>
              </div>
            </div>

            {draftsError && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-300">
                {draftsError}
              </div>
            )}
            {draftsNotice && !draftsError && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-300">
                {draftsNotice}
              </div>
            )}

            {drafts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-5 py-10 text-center">
                <p className="text-sm font-semibold text-slate-300">
                  {loadingDrafts ? 'Carregando projetos...' : 'Nenhum rascunho encontrado'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Clique em &quot;Salvar Rascunho&quot; para persistir o projeto atual no backend.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {drafts.map((proj) => (
                  <div
                    key={proj.id}
                    className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                      activeProjectId === proj.id
                        ? 'border-orange-500/60 bg-orange-500/5'
                        : 'border-slate-800 bg-slate-950/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="rounded-full bg-orange-500/15 px-2 py-0.5 font-semibold text-orange-400">
                          {proj.subreddit}
                        </span>
                        <span className="rounded-full bg-slate-800 px-2 py-0.5 text-slate-300">
                          {proj.aspectRatio}
                        </span>
                        <span className="rounded-full bg-slate-800 px-2 py-0.5 text-cyan-300">
                          Voz: {proj.voiceName}
                        </span>
                      </div>
                      <h3 className="mt-1 truncate text-sm font-bold text-white">{proj.title}</h3>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenDraft(proj)}
                        className="cursor-pointer rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-100 hover:bg-slate-700"
                      >
                        Abrir
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteDraft(proj.id)}
                        className="cursor-pointer rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/15"
                      >
                        Excluir
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* COLUNA DIREITA: Preview Live Sticky & Exportação */}
      <aside className="xl:sticky xl:top-6 xl:self-start">
        <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-4 shadow-2xl shadow-black/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">
                {previewMode === 'thumbnail'
                  ? 'Preview da Thumbnail'
                  : renderEngine === 'hyperframes'
                    ? 'Preview HyperFrames (GSAP)'
                    : 'Preview Canvas Fallback'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {previewMode === 'thumbnail'
                  ? `${thumbnailSettings.aspectRatio === '9:16' ? '1080×1920' : '1280×720'} • ${activeThumbnailVariant.angleLabel}`
                  : `${aspectRatio === '9:16' ? '1080×1920 (Shorts/TikTok)' : '1920×1080 (YouTube)'} • ${activePhaseLabel}`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewMode('video');
                    setRenderEngine('hyperframes');
                  }}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                    previewMode === 'video' && renderEngine === 'hyperframes'
                      ? 'bg-orange-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  ⚡ HyperFrames
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewMode('video');
                    setRenderEngine('canvas_fallback');
                  }}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                    previewMode === 'video' && renderEngine === 'canvas_fallback'
                      ? 'bg-amber-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  🎨 Canvas
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('thumbnail')}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                    previewMode === 'thumbnail'
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  🖼️ Thumbnail
                </button>
              </div>
              {previewMode === 'video' && renderEngine === 'canvas_fallback' && (
                <span className="rounded-full bg-slate-800 px-2.5 py-1 font-mono text-[11px] font-bold text-orange-400">
                  {formatClock(currentTimeSec)} / {formatClock(totalDurationSec)}
                </span>
              )}
            </div>
          </div>

          {/* Mantém RedditVideoCanvas sempre montado para captura limpa instantânea de Thumbnail */}
          <div
            className={
              previewMode === 'video' && renderEngine === 'canvas_fallback' ? 'block' : 'hidden'
            }
          >
            <RedditVideoCanvas
              ref={canvasHandleRef}
              aspectRatio={aspectRatio}
              script={script}
              timedSegments={timedSegments}
              currentTimeSec={currentTimeSec}
              isPlaying={isPlaying}
              visualMode={visualMode}
              cardTheme={cardTheme}
              accentColor={accentColor}
              background={background}
              onCorsFallback={handleCorsFallback}
            />
          </div>

          {previewMode === 'video' && renderEngine === 'hyperframes' && (
            <div className="space-y-2">
              <HyperframesPreviewPlayer
                html={hyperframesPreviewHtml}
                aspectRatio={aspectRatio}
                onError={handleHyperframesPreviewError}
              />
              {hyperframesPreviewError && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                  {hyperframesPreviewError}
                </div>
              )}
            </div>
          )}

          {previewMode === 'thumbnail' && (
            <div className="space-y-3">
              <ThumbnailPreviewCanvas
                ref={thumbnailCanvasHandleRef}
                variant={activeThumbnailVariant}
                settings={thumbnailSettings}
                redditMeta={thumbnailRedditMeta}
                backdropSrc={activeThumbnailBackdrop.src}
                onExportError={(msg) => setThumbImageError(msg)}
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadThumbnail('png')}
                  className="cursor-pointer rounded-xl bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white transition hover:bg-emerald-500"
                >
                  ⬇ Baixar PNG
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadThumbnail('jpeg')}
                  className="cursor-pointer rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-extrabold text-emerald-200 transition hover:bg-emerald-500/25"
                >
                  ⬇ Baixar JPG
                </button>
              </div>
              <button
                type="button"
                onClick={handleCaptureVideoFrameForThumbnail}
                className="w-full cursor-pointer rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3 py-2 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/20"
              >
                🎞️ Capturar Frame Atual do Vídeo ({formatClock(currentTimeSec)})
              </button>
            </div>
          )}

          {corsWarning && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] leading-snug text-amber-300">
              {corsWarning}
            </div>
          )}

          {/* Timeline Scrubber (modo Canvas e Thumbnail) */}
          {(previewMode === 'thumbnail' || renderEngine === 'canvas_fallback') && (
            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-orange-600 text-sm font-bold text-white shadow transition hover:bg-orange-500"
                  aria-label={isPlaying ? 'Pausar preview' : 'Reproduzir preview'}
                >
                  {isPlaying ? '❚❚' : '▶'}
                </button>

                <div className="min-w-0 flex-1 space-y-1">
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0.1, totalDurationSec)}
                    step={0.05}
                    value={Math.min(currentTimeSec, totalDurationSec)}
                    onChange={(e) => handleScrub(Number(e.target.value))}
                    className="w-full cursor-pointer accent-orange-500"
                  />
                  <div className="flex gap-0.5 overflow-hidden rounded-full bg-slate-800 p-0.5">
                    {timedSegments.map((seg) => {
                      const widthPct =
                        totalDurationSec > 0 ? (seg.durationSec / totalDurationSec) * 100 : 20;
                      const isSegActive = snapshot.activeSegmentIndex === seg.index;
                      return (
                        <button
                          key={seg.id}
                          type="button"
                          title={`${PHASE_LABELS[seg.phase]} (${formatClock(seg.startSec)})`}
                          onClick={() => handleScrub(seg.startSec + 0.05)}
                          style={{ width: `${widthPct}%` }}
                          className={`h-2 cursor-pointer rounded-full transition ${
                            isSegActive ? 'bg-orange-500' : 'bg-slate-600/70 hover:bg-slate-400'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  Fase: <strong className="text-slate-200">{activePhaseLabel}</strong>
                </span>
                <span>{Math.round(progressPercent)}% concluído</span>
              </div>
            </div>
          )}

          {/* Exportação: HyperFrames (Motor Local + ZIP) & Fallback Rápido Canvas */}
          <div className="space-y-3 border-t border-slate-800 pt-3">
            {renderEngine === 'hyperframes' ? (
              <div className="space-y-2.5">
                {/* 1. Motor Local HyperFrames */}
                <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-100">
                        {hyperframes.engineStatus.online ? '🟢 Online' : '⚪ Offline'}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Motor Local HyperFrames
                        {hyperframes.engineStatus.version
                          ? ` v${hyperframes.engineStatus.version}`
                          : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={hyperframes.checkingEngine}
                      onClick={() => void hyperframes.checkEngineHealth()}
                      className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-60"
                    >
                      {hyperframes.checkingEngine ? 'Verificando...' : '↻ Verificar'}
                    </button>
                  </div>

                  {!hyperframes.engineStatus.online && (
                    <p className="truncate rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 font-mono text-[10px] text-slate-400">
                      Set-Location hyperframes-engine; npm run dev
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-400">Qualidade</span>
                    <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-slate-900 p-0.5">
                      {(
                        [
                          { id: 'draft', label: 'Draft' },
                          { id: 'standard', label: 'Standard' },
                          { id: 'high', label: 'High' },
                        ] as Array<{ id: HyperframesQuality; label: string }>
                      ).map((q) => (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => setHyperframesQuality(q.id)}
                          className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                            hyperframesQuality === q.id
                              ? 'bg-orange-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {q.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {hyperframes.renderState === 'rendering' ? (
                    <div className="space-y-2 rounded-lg border border-orange-500/30 bg-orange-500/10 p-2.5">
                      <div className="flex items-center justify-between text-xs font-bold text-orange-300">
                        <span className="truncate">
                          {hyperframes.renderMessage || 'Renderizando MP4 HD...'}
                        </span>
                        <span className="ml-2 shrink-0 font-mono">
                          {hyperframes.renderProgress}%
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400 transition-[width] duration-150"
                          style={{ width: `${hyperframes.renderProgress}%` }}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={hyperframes.cancelRender}
                        className="w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-900 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                      >
                        Cancelar Renderização
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!hyperframes.engineStatus.online}
                      onClick={() => void handleStartHyperframesRender()}
                      className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 px-4 py-3 text-sm font-extrabold text-white shadow-lg shadow-orange-950/50 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      🎬 Renderizar MP4 HD (HyperFrames)
                    </button>
                  )}

                  {hyperframes.renderError && (
                    <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-300">
                      {hyperframes.renderError}
                    </div>
                  )}

                  {hyperframes.renderState === 'done' && hyperframes.renderedUrl && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-emerald-300">
                          MP4 HD pronto (.{hyperframes.renderedFormat.toUpperCase()})
                        </p>
                        <p className="truncate text-[10px] text-emerald-200/70">
                          HyperFrames {aspectRatio} • {hyperframesQuality}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <a
                          href={hyperframes.renderedUrl}
                          download={`dope-hyperframes-${aspectRatio.replace(':', 'x')}.${hyperframes.renderedFormat}`}
                          className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                        >
                          ⬇ Baixar
                        </a>
                        <button
                          type="button"
                          onClick={hyperframes.cleanupRender}
                          className="cursor-pointer rounded-lg border border-emerald-500/30 px-2 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/10"
                        >
                          Limpar
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. Baixar Projeto .zip (sempre ativo) */}
                <button
                  type="button"
                  disabled={zipExporting}
                  onClick={() => void handleDownloadHyperframesZip()}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-xs font-extrabold text-cyan-200 transition hover:bg-cyan-500/20 disabled:opacity-60"
                >
                  {zipExporting
                    ? 'Empacotando projeto .zip...'
                    : '📦 Baixar Projeto HyperFrames (.zip)'}
                </button>
                {zipError && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-300">
                    {zipError}
                  </div>
                )}

                {/* 3. Fallback rápido pelo navegador */}
                {exporter.exportState !== 'exporting' && (
                  <button
                    type="button"
                    onClick={() => void handleStartVideoExport()}
                    className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2.5 text-xs font-bold text-slate-200 transition hover:bg-slate-700"
                  >
                    ⚡ Exportar Rápido pelo Navegador
                  </button>
                )}
              </div>
            ) : (
              exporter.exportState !== 'exporting' && (
                <button
                  type="button"
                  onClick={() => void handleStartVideoExport()}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-600 px-5 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-emerald-950/50 transition hover:brightness-110"
                >
                  🎬 Renderizar &amp; Baixar Vídeo ({aspectRatio})
                </button>
              )
            )}

            {/* Progresso / Resultado do Exportador Canvas (visível em ambos os modos quando ativo) */}
            {exporter.exportState === 'exporting' && (
              <div className="space-y-2 rounded-xl border border-orange-500/30 bg-orange-500/10 p-3">
                <div className="flex items-center justify-between text-xs font-bold text-orange-300">
                  <span>Renderizando no Navegador (30 FPS)...</span>
                  <span>{exporter.exportProgress}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400 transition-[width] duration-150"
                    style={{ width: `${exporter.exportProgress}%` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={exporter.cancelExport}
                  className="w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-900 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  Cancelar Renderização
                </button>
              </div>
            )}

            {exporter.exportError && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {exporter.exportError}
              </div>
            )}

            {exporter.exportState === 'done' && exporter.exportedUrl && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-emerald-300">
                    Vídeo pronto (.{exporter.exportedExtension.toUpperCase()})
                  </p>
                  <p className="truncate text-[10px] text-emerald-200/70">
                    {exporter.exportMimeType}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <a
                    href={exporter.exportedUrl}
                    download={`dope-reddit-${aspectRatio.replace(':', 'x')}.${exporter.exportedExtension}`}
                    className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                  >
                    ⬇ Baixar
                  </a>
                  <button
                    type="button"
                    onClick={exporter.cleanupExport}
                    className="cursor-pointer rounded-lg border border-emerald-500/30 px-2 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/10"
                  >
                    Limpar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>
      </div>
    </div>
  );
}
