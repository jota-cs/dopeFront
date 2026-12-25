export interface RedditTopComment {
  author: string;
  body: string;
  ups: number;
}

export interface RedditStoryItem {
  id: string;
  subreddit: string;
  title: string;
  author: string;
  ups: number;
  num_comments: number;
  permalink: string;
  selftext: string;
  top_comments?: RedditTopComment[];
}

export type AspectRatio = '9:16' | '16:9';
export type TargetDuration = 'short_60' | 'medium_120' | 'long_180';
export type TensionLevel =
  | 'high_suspense'
  | 'explosive_drama'
  | 'cold_revenge'
  | 'mystery_creep';
export type ScriptLanguage = 'pt-BR' | 'en-US';

export interface GenerateScriptRequest {
  post: {
    subreddit: string;
    title: string;
    author: string;
    ups?: number;
    num_comments?: number;
    selftext?: string;
    top_comments?: RedditTopComment[];
  };
  options: {
    aspectRatio: AspectRatio;
    targetDuration: TargetDuration;
    tensionLevel: TensionLevel;
    language: ScriptLanguage;
  };
}

export type ScriptPhase = 'hook' | 'setup' | 'tension' | 'climax' | 'cta';

export type StudioVoiceName =
  | 'Algenib'
  | 'Enceladus'
  | 'Fenrir'
  | 'Kore'
  | 'Charon'
  | 'Sulafat'
  | 'Zephyr'
  | 'Puck';

export type StoryArchetype =
  | 'revenge'
  | 'ulpt'
  | 'confession'
  | 'boru'
  | 'mystery'
  | 'general';

export type VisualReadingMode = 'hook_card_captions' | 'reading_in_card';
export type RedditCardTheme = 'dark' | 'light';

export type ThumbnailLayoutPreset = 'reddit_spotlight' | 'split_drama' | 'viral_shock';
export type ThumbnailAngle = 'shock' | 'tension' | 'mystery';
export type ThumbnailModelTier = 'balanced' | 'fast';
export type ThumbnailBackdropMode = 'ai_art' | 'video_frame' | 'custom_image';

export interface ThumbnailConceptVariant {
  id: string;
  angle: ThumbnailAngle;
  angleLabel: string;
  headline: string;
  highlightWord: string;
  badgeText: string;
  subtext: string;
  layoutPreset: ThumbnailLayoutPreset;
  recommendedAccentHex: string;
  imagePrompt: string;
}

export interface GenerateThumbnailConceptsRequest {
  context: {
    title: string;
    subreddit: string;
    author: string;
    upsLabel?: string;
    commentsLabel?: string;
    hookTitle: string;
    archetype: StoryArchetype;
    tensionLevel: TensionLevel;
    aspectRatio: AspectRatio;
    language: ScriptLanguage;
    accentColor?: string;
    cardTheme?: RedditCardTheme;
    segmentsSummary: string;
  };
}

export interface GeneratedThumbnailConceptsResponse {
  variants: ThumbnailConceptVariant[];
}

export interface GenerateThumbnailImageRequest {
  prompt: string;
  aspectRatio: AspectRatio;
  modelTier?: ThumbnailModelTier;
}

export interface ThumbnailVisualSettings {
  aspectRatio: AspectRatio;
  backdropMode: ThumbnailBackdropMode;
  blurPx: number;
  dimOverlay: number;
  showMetrics: boolean;
  accentColor: string;
  cardTheme: RedditCardTheme;
}

export interface StudioScriptSegment {
  id: string;
  phase: ScriptPhase;
  displayText: string;
  ttsTranscript: string;
  estimatedDurationSec: number;
}

export interface GeneratedStudioScript {
  title: string;
  archetype: StoryArchetype;
  suggestedVoice: StudioVoiceName;
  ttsStyleInstruction: string;
  redditCard: {
    subreddit: string;
    author: string;
    upsLabel: string;
    commentsLabel: string;
    hookTitle: string;
  };
  segments: StudioScriptSegment[];
  thumbnailConcepts?: ThumbnailConceptVariant[];
}

export interface StudioTtsRequest {
  transcript: string;
  voice: StudioVoiceName;
  style?: string;
  modelTier?: 'flash' | 'flash-lite';
}

export interface SaveVideoProjectRequest {
  id?: string;
  title: string;
  subreddit: string;
  aspectRatio: AspectRatio;
  visualMode: VisualReadingMode;
  voiceName: StudioVoiceName;
  scriptData: GeneratedStudioScript;
}

export interface SavedVideoProject {
  id: string;
  title: string;
  subreddit: string;
  aspectRatio: AspectRatio;
  visualMode: VisualReadingMode;
  voiceName: StudioVoiceName;
  scriptData: GeneratedStudioScript;
  createdAt?: string;
  updatedAt?: string;
}

export interface DeleteProjectResponse {
  deleted: true;
}

export type ProceduralPresetId =
  | 'minecraft_blocks'
  | 'neon_runner'
  | 'amber_particles';

export interface BackgroundConfig {
  type: 'procedural' | 'local_file' | 'external_url';
  videoUrl?: string;
  videoLabel?: string;
  proceduralPreset: ProceduralPresetId;
  dimOverlay: number;
}

export interface BackgroundPresetOption {
  id: ProceduralPresetId;
  name: string;
  subtitle: string;
  badge: string;
  accentGradient: string;
}

export interface CustomExternalBgPreset {
  id: string;
  label: string;
  url: string;
  createdAt: string;
}

export interface VoiceOption {
  name: StudioVoiceName;
  label: string;
  profile: string;
  recommendedFor: string;
  genderLabel: 'Grave' | 'Neutra' | 'Expressiva' | 'Suave';
}

export interface ExtractorBatchPost {
  reddit_id?: string;
  titulo: string;
  autor?: string;
  upvotes?: number;
  comentarios?: number;
  texto_apoio?: string;
  link?: string;
  top_comments?: RedditTopComment[];
}

export interface ExtractorJsonBatch {
  subreddit?: string;
  posts_relevantes?: ExtractorBatchPost[];
}

export type VideoRenderEngine = 'hyperframes' | 'canvas_fallback';
export type GsapAnimationStyle = 'pop_dynamic' | 'editorial_smooth' | 'kinetic_tension';
export type HyperframesQuality = 'draft' | 'standard' | 'high';

export interface HyperframesEngineStatus {
  online: boolean;
  version?: string;
  ffmpegReady?: boolean;
  busy?: boolean;
  nodeVersion?: string;
}
