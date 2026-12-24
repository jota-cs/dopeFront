import { useRef, type ChangeEvent } from 'react';
import {
  ACCENT_COLOR_OPTIONS,
  THUMBNAIL_LAYOUT_OPTIONS,
  VIDEO_PART_PRESETS,
} from '../../constants/backgroundPresets';
import type {
  AspectRatio,
  RedditCardTheme,
  ScriptLanguage,
  StoryArchetype,
  ThumbnailBackdropMode,
  ThumbnailConceptVariant,
  ThumbnailLayoutPreset,
  ThumbnailModelTier,
  ThumbnailVisualSettings,
} from '../../types/studio.types';

interface ThumbnailStudioPanelProps {
  inheritedFilters: {
    subreddit: string;
    archetype: StoryArchetype;
    tensionLabel: string;
    language: ScriptLanguage;
  };
  defaultPostTitle: string;
  variants: ThumbnailConceptVariant[];
  activeVariantId: string;
  onSelectVariant: (variantId: string) => void;
  onUpdateVariant: (
    variantId: string,
    patch: Partial<
      Pick<
        ThumbnailConceptVariant,
        'headline' | 'highlightWord' | 'badgeText' | 'subtext' | 'layoutPreset' | 'imagePrompt'
      >
    >,
  ) => void;
  settings: ThumbnailVisualSettings;
  onUpdateSettings: (patch: Partial<ThumbnailVisualSettings>) => void;
  modelTier: ThumbnailModelTier;
  onChangeModelTier: (tier: ThumbnailModelTier) => void;
  generatingConcepts: boolean;
  generatingImage: boolean;
  conceptsError: string;
  conceptsSuccess: string;
  imageError: string;
  imageSuccess: string;
  hasActiveBackdrop: boolean;
  activeBackdropLabel: string;
  onGenerateConcepts: () => void;
  onGenerateAiImage: () => void;
  onCaptureVideoFrame: () => void;
  onUploadCustomImage: (file: File) => void;
  onClearBackdrop: () => void;
  onDownload: (format: 'png' | 'jpeg') => void;
}

const ARCHETYPE_LABELS: Record<StoryArchetype, string> = {
  revenge: 'Vingança',
  ulpt: 'ULPT / Malicioso',
  confession: 'Confissão',
  boru: 'BORU / Desdobramento',
  mystery: 'Mistério',
  general: 'Geral',
};

const ANGLE_BADGE_CLASSES: Record<ThumbnailConceptVariant['angle'], string> = {
  shock: 'bg-orange-500/15 text-orange-300 border-orange-500/35',
  tension: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  mystery: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
};

const KNOWN_DOT_CLASSES: Record<string, string> = {
  '#ff4500': 'bg-[#FF4500]',
  '#facc15': 'bg-[#FACC15]',
  '#22d3ee': 'bg-[#22D3EE]',
  '#a855f7': 'bg-[#A855F7]',
  '#10b981': 'bg-emerald-500',
  '#ef4444': 'bg-red-500',
  '#3b82f6': 'bg-blue-500',
  '#f97316': 'bg-orange-500',
};

function getAccentDotClass(hex: string): string {
  return KNOWN_DOT_CLASSES[hex.trim().toLowerCase()] ?? 'bg-orange-500';
}

export function ThumbnailStudioPanel({
  inheritedFilters,
  defaultPostTitle,
  variants,
  activeVariantId,
  onSelectVariant,
  onUpdateVariant,
  settings,
  onUpdateSettings,
  modelTier,
  onChangeModelTier,
  generatingConcepts,
  generatingImage,
  conceptsError,
  conceptsSuccess,
  imageError,
  imageSuccess,
  hasActiveBackdrop,
  activeBackdropLabel,
  onGenerateConcepts,
  onGenerateAiImage,
  onCaptureVideoFrame,
  onUploadCustomImage,
  onClearBackdrop,
  onDownload,
}: ThumbnailStudioPanelProps) {
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const activeVariant =
    variants.find((item) => item.id === activeVariantId) ?? variants[0];

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    onUploadCustomImage(file);
    event.target.value = '';
  }

  if (!activeVariant) {
    return null;
  }

  const cleanDefaultPostTitle = defaultPostTitle.trim().slice(0, 160);
  const currentBadgeNormalized = activeVariant.badgeText.trim().toUpperCase();
  const isNoPartSelected = activeVariant.badgeText.trim().length === 0;
  const matchedAccent = ACCENT_COLOR_OPTIONS.some(
    (opt) => opt.hex.toLowerCase() === activeVariant.recommendedAccentHex.toLowerCase(),
  );

  return (
    <div className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-xl shadow-black/25">
      {/* Cabeçalho Minimalista */}
      <div className="flex flex-col gap-3 border-b border-slate-800 pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">Thumbnail Minimalista Reddit</h2>
            <p className="text-xs text-slate-400">
              Foco total no título claro da história, parte do vídeo e fundo suave em blur.
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-950 p-1">
            {(['9:16', '16:9'] as AspectRatio[]).map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => onUpdateSettings({ aspectRatio: ratio })}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  settings.aspectRatio === ratio
                    ? 'bg-orange-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {ratio}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-1 font-semibold text-orange-300">
            {inheritedFilters.subreddit || 'r/stories'}
          </span>
          <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-1 font-semibold text-slate-200">
            {ARCHETYPE_LABELS[inheritedFilters.archetype]}
          </span>
          <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-1 font-semibold text-cyan-300">
            {inheritedFilters.language.toUpperCase()}
          </span>
          <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-1 font-semibold text-emerald-300">
            {settings.aspectRatio === '9:16' ? '1080×1920' : '1280×720'}
          </span>
        </div>
      </div>

      {/* BLOCO 1 — Título do Vídeo & Parte (Destaque Principal) */}
      <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="thumb-video-title"
              className="text-xs font-bold text-white"
            >
              Título do Vídeo na Thumbnail
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!cleanDefaultPostTitle}
                onClick={() =>
                  onUpdateVariant(activeVariant.id, { headline: cleanDefaultPostTitle })
                }
                className="cursor-pointer rounded-lg border border-orange-500/40 bg-orange-500/10 px-2.5 py-1 text-[11px] font-bold text-orange-300 transition hover:bg-orange-500/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                ↺ Usar título do post
              </button>
              <span className="font-mono text-[10px] text-slate-500">
                {activeVariant.headline.length}/160
              </span>
            </div>
          </div>

          <textarea
            id="thumb-video-title"
            rows={2}
            maxLength={160}
            value={activeVariant.headline}
            onChange={(e) =>
              onUpdateVariant(activeVariant.id, { headline: e.target.value })
            }
            placeholder="Ex: Meu diretor exigiu que eu seguisse o contrato ao pé da letra e perdeu nosso maior cliente"
            className="w-full resize-none rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm leading-relaxed font-medium text-slate-100 outline-none focus:border-orange-500"
          />
        </div>

        {/* Qual é a Parte do Vídeo? */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white">Qual é a Parte do Vídeo?</span>
            <span className="font-mono text-[10px] text-slate-500">
              {activeVariant.badgeText.length}/36
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {VIDEO_PART_PRESETS.map((partLabel) => {
              const isSelected = currentBadgeNormalized === partLabel;
              return (
                <button
                  key={partLabel}
                  type="button"
                  onClick={() =>
                    onUpdateVariant(activeVariant.id, { badgeText: partLabel })
                  }
                  className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                    isSelected
                      ? 'border-orange-500 bg-orange-600 text-white shadow'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500 hover:text-white'
                  }`}
                >
                  {partLabel}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onUpdateVariant(activeVariant.id, { badgeText: '' })}
              className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                isNoPartSelected
                  ? 'border-slate-400 bg-slate-700 text-white'
                  : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-600 hover:text-slate-200'
              }`}
            >
              Sem Parte
            </button>
          </div>

          <input
            type="text"
            maxLength={36}
            value={activeVariant.badgeText}
            onChange={(e) =>
              onUpdateVariant(activeVariant.id, { badgeText: e.target.value })
            }
            placeholder="Rótulo livre (ex.: PARTE 4, EP. 2 — ou deixe vazio para ocultar)"
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-100 outline-none focus:border-orange-500"
          />
        </div>

        {/* Destacar trecho (opcional) */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <label
              htmlFor="thumb-highlight-word"
              className="font-semibold text-slate-300"
            >
              Destacar trecho (opcional)
            </label>
            <span className="font-mono text-[10px] text-slate-500">
              {activeVariant.highlightWord.length}/40
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              id="thumb-highlight-word"
              type="text"
              maxLength={40}
              value={activeVariant.highlightWord}
              onChange={(e) =>
                onUpdateVariant(activeVariant.id, { highlightWord: e.target.value })
              }
              placeholder="Vazio = título 100% neutro sem cor extra"
              className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-amber-200 outline-none focus:border-orange-500"
            />
            <button
              type="button"
              disabled={!activeVariant.highlightWord}
              onClick={() =>
                onUpdateVariant(activeVariant.id, { highlightWord: '' })
              }
              className="cursor-pointer rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              Limpar
            </button>
          </div>
        </div>
      </div>

      {/* BLOCO 2 — Fundo Minimalista com Blur (Frame do Vídeo ou Contexto) */}
      <div className="space-y-3.5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">Fundo Minimalista com Blur</h3>
            <p className="text-[11px] text-slate-400">
              {hasActiveBackdrop
                ? `Ativo: ${activeBackdropLabel}`
                : 'Fundo escuro suave minimalista (sem imagem)'}
            </p>
          </div>
          {hasActiveBackdrop && (
            <button
              type="button"
              onClick={onClearBackdrop}
              className="cursor-pointer rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-400 hover:bg-slate-800 hover:text-red-300"
            >
              Remover fundo
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(
            [
              { id: 'video_frame', label: '🎞️ Frame do Vídeo' },
              { id: 'ai_art', label: '🎨 Contexto IA' },
              { id: 'custom_image', label: '🖼️ Imagem Local' },
            ] as Array<{ id: ThumbnailBackdropMode; label: string }>
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => onUpdateSettings({ backdropMode: mode.id })}
              className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-bold transition ${
                settings.backdropMode === mode.id
                  ? 'bg-orange-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        {settings.backdropMode === 'video_frame' && (
          <div className="space-y-2 pt-0.5">
            <p className="text-xs leading-relaxed text-slate-400">
              Usa o frame limpo do vídeo atual (sem textos por cima) com desfoque suave no fundo.
            </p>
            <button
              type="button"
              onClick={onCaptureVideoFrame}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-4 py-2.5 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/25"
            >
              🎞️ Atualizar com Frame Atual do Vídeo ({settings.aspectRatio})
            </button>
          </div>
        )}

        {settings.backdropMode === 'ai_art' && (
          <div className="space-y-3 pt-0.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                Modelo Contextual
              </span>
              <div className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 p-1">
                <button
                  type="button"
                  onClick={() => onChangeModelTier('balanced')}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                    modelTier === 'balanced'
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Nano Banana 2.1
                </button>
                <button
                  type="button"
                  onClick={() => onChangeModelTier('fast')}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                    modelTier === 'fast'
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Flash Lite
                </button>
              </div>
            </div>

            <label className="block space-y-1">
              <span className="flex items-center justify-between text-xs font-semibold text-slate-300">
                <span>Cena de Contexto (em inglês, sem textos)</span>
                <span className="font-mono text-[10px] text-slate-500">
                  {activeVariant.imagePrompt.length}/1200
                </span>
              </span>
              <textarea
                rows={2}
                maxLength={1200}
                value={activeVariant.imagePrompt}
                onChange={(e) =>
                  onUpdateVariant(activeVariant.id, { imagePrompt: e.target.value })
                }
                placeholder="Minimalist atmospheric background scene matching the story..."
                className="w-full resize-y rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs leading-relaxed text-slate-100 outline-none focus:border-orange-500"
              />
            </label>

            <button
              type="button"
              disabled={generatingImage}
              onClick={onGenerateAiImage}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 px-4 py-2.5 text-xs font-extrabold text-white shadow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {generatingImage
                ? 'Gerando cena contextual...'
                : '🎨 Gerar Contexto Suave com IA'}
            </button>
          </div>
        )}

        {settings.backdropMode === 'custom_image' && (
          <div className="space-y-2 pt-0.5">
            <input
              ref={imageInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-100 transition hover:bg-slate-700"
            >
              📁 Selecionar Imagem Local (PNG / JPG / WEBP)
            </button>
          </div>
        )}

        {imageError && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-300">
            {imageError}
          </div>
        )}
        {imageSuccess && !imageError && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300">
            {imageSuccess}
          </div>
        )}

        {/* Sliders de Blur e Escurecimento */}
        <div className="grid grid-cols-1 gap-4 border-t border-slate-800/80 pt-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-200">Desfoque do Fundo (Blur)</span>
              <span className="font-mono text-orange-400">{settings.blurPx}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={32}
              step={1}
              value={settings.blurPx}
              onChange={(e) =>
                onUpdateSettings({ blurPx: Number(e.target.value) })
              }
              className="w-full cursor-pointer accent-orange-500"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-200">Escurecimento</span>
              <span className="font-mono text-orange-400">
                {Math.round(settings.dimOverlay * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={80}
              step={1}
              value={Math.round(settings.dimOverlay * 100)}
              onChange={(e) =>
                onUpdateSettings({ dimOverlay: Number(e.target.value) / 100 })
              }
              className="w-full cursor-pointer accent-orange-500"
            />
          </div>
        </div>
      </div>

      {/* BLOCO 3 — Layout Minimalista & Aparência */}
      <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-white">Layout Minimalista &amp; Aparência</h3>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {THUMBNAIL_LAYOUT_OPTIONS.map((preset) => {
              const isActive = activeVariant.layoutPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onUpdateVariant(activeVariant.id, {
                      layoutPreset: preset.id as ThumbnailLayoutPreset,
                    })
                  }
                  className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                    isActive
                      ? 'border-orange-500 bg-orange-500/10 ring-1 ring-orange-500/40'
                      : 'border-slate-800 bg-slate-900/70 hover:border-slate-600'
                  }`}
                >
                  <p className="text-xs font-bold text-white">{preset.name}</p>
                  <p className="mt-1 text-[11px] leading-snug text-slate-400">
                    {preset.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              Cor do Selo da Parte
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {ACCENT_COLOR_OPTIONS.map((color) => (
                <button
                  key={color.hex}
                  type="button"
                  onClick={() => onUpdateSettings({ accentColor: color.hex })}
                  className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                    settings.accentColor.toLowerCase() === color.hex.toLowerCase()
                      ? 'border-white bg-slate-800 text-white'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span
                    className={`mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle ${color.dotClass}`}
                  />
                  {color.label.split(' ')[0]}
                </button>
              ))}
              {!matchedAccent && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ accentColor: activeVariant.recommendedAccentHex })
                  }
                  className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                    settings.accentColor.toLowerCase() ===
                    activeVariant.recommendedAccentHex.toLowerCase()
                      ? 'border-white bg-slate-800 text-white'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span
                    className={`mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle ${getAccentDotClass(
                      activeVariant.recommendedAccentHex,
                    )}`}
                  />
                  Sugerida
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              Tema do Card
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'dark', label: '🌙 Dark' },
                  { id: 'light', label: '☀️ Light' },
                ] as Array<{ id: RedditCardTheme; label: string }>
              ).map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => onUpdateSettings({ cardTheme: theme.id })}
                  className={`cursor-pointer rounded-lg py-1.5 text-xs font-bold transition ${
                    settings.cardTheme === theme.id
                      ? 'bg-orange-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {theme.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 select-none">
          <input
            type="checkbox"
            checked={settings.showMetrics}
            onChange={(e) =>
              onUpdateSettings({ showMetrics: e.target.checked })
            }
            className="h-3.5 w-3.5 cursor-pointer accent-orange-500"
          />
          <span>Mostrar upvotes e comentários</span>
        </label>
      </div>

      {/* BLOCO 4 — Sugestões de Título com IA (A/B/C) & Download PNG / JPG */}
      <div className="space-y-3.5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">Sugestões de Título com IA (A/B/C)</h3>
            <p className="text-[11px] text-slate-400">
              Gere 3 opções de títulos claros em escrita natural baseados na história.
            </p>
          </div>
          <button
            type="button"
            disabled={generatingConcepts}
            onClick={onGenerateConcepts}
            className="cursor-pointer rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 px-4 py-2 text-xs font-extrabold text-white shadow-lg shadow-orange-950/40 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {generatingConcepts
              ? 'Sugerindo títulos...'
              : '✨ Sugerir 3 Títulos Claros com IA'}
          </button>
        </div>

        {conceptsError && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs font-medium text-red-300">
            {conceptsError}
          </div>
        )}
        {conceptsSuccess && !conceptsError && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-300">
            {conceptsSuccess}
          </div>
        )}

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {variants.map((variant, idx) => {
            const isSelected = variant.id === activeVariant.id;
            const letter = String.fromCharCode(65 + idx);
            return (
              <button
                key={variant.id}
                type="button"
                onClick={() => onSelectVariant(variant.id)}
                className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                  isSelected
                    ? 'border-orange-500 bg-orange-500/10 ring-1 ring-orange-500/40'
                    : 'border-slate-800 bg-slate-900/70 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${ANGLE_BADGE_CLASSES[variant.angle]}`}
                  >
                    {letter} • {variant.angleLabel}
                  </span>
                  <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                    {variant.badgeText.trim() || 'Sem parte'}
                  </span>
                </div>
                <p className="mt-2 line-clamp-3 text-xs leading-snug font-semibold text-slate-100">
                  {variant.headline}
                </p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => onDownload('png')}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-3 text-sm font-extrabold text-white shadow-lg shadow-emerald-950/40 transition hover:brightness-110"
          >
            ⬇ Baixar PNG ({settings.aspectRatio})
          </button>
          <button
            type="button"
            onClick={() => onDownload('jpeg')}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-5 py-3 text-sm font-extrabold text-emerald-200 transition hover:bg-emerald-500/25"
          >
            ⬇ Baixar JPG ({settings.aspectRatio})
          </button>
        </div>
      </div>
    </div>
  );
}
