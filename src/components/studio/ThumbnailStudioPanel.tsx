import { useRef, type ChangeEvent } from 'react';
import {
  ACCENT_COLOR_OPTIONS,
  THUMBNAIL_LAYOUT_OPTIONS,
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
  shock: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  tension: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  mystery: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
};

export function ThumbnailStudioPanel({
  inheritedFilters,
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

  const matchedAccent = ACCENT_COLOR_OPTIONS.some(
    (opt) => opt.hex.toLowerCase() === activeVariant.recommendedAccentHex.toLowerCase(),
  );

  return (
    <div className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-xl shadow-black/25">
      {/* Cabeçalho e Filtros Herdados */}
      <div className="flex flex-col gap-3 border-b border-slate-800 pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">Gerador Dinâmico de Thumbnails</h2>
            <p className="text-xs text-slate-400">
              Variações A/B/C com arte IA, captura limpa do frame e edição ao vivo no canvas.
            </p>
          </div>
          {/* Seletor rápido de proporção */}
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

        {/* Chips dos filtros herdados do vídeo */}
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-1 font-semibold text-orange-300">
            {inheritedFilters.subreddit || 'r/stories'}
          </span>
          <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-1 font-semibold text-slate-200">
            Arquétipo: {ARCHETYPE_LABELS[inheritedFilters.archetype]}
          </span>
          <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-1 font-semibold text-amber-300">
            {inheritedFilters.tensionLabel}
          </span>
          <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-1 font-semibold text-cyan-300">
            {inheritedFilters.language.toUpperCase()}
          </span>
          <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-1 font-semibold text-emerald-300">
            Saída: {settings.aspectRatio === '9:16' ? '1080×1920' : '1280×720'}
          </span>
        </div>
      </div>

      {/* Gerar 3 Variações A/B/C */}
      <div className="space-y-3">
        <button
          type="button"
          disabled={generatingConcepts}
          onClick={onGenerateConcepts}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 px-5 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-orange-950/50 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {generatingConcepts
            ? 'Gerando 3 variações contextuais com IA...'
            : '✨ Gerar 3 Variações Dinâmicas (A/B/C)'}
        </button>

        {conceptsError && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-300">
            {conceptsError}
          </div>
        )}
        {conceptsSuccess && !conceptsError && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-300">
            {conceptsSuccess}
          </div>
        )}

        {/* 3 Cards clicáveis (Choque, Tensão, Mistério) */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {variants.map((variant, idx) => {
            const isSelected = variant.id === activeVariant.id;
            const letter = String.fromCharCode(65 + idx);
            return (
              <button
                key={variant.id}
                type="button"
                onClick={() => onSelectVariant(variant.id)}
                className={`cursor-pointer rounded-xl border p-3.5 text-left transition ${
                  isSelected
                    ? 'border-orange-500 bg-orange-500/10 ring-1 ring-orange-500/40'
                    : 'border-slate-800 bg-slate-950/60 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${ANGLE_BADGE_CLASSES[variant.angle]}`}
                  >
                    {letter} • {variant.angleLabel}
                  </span>
                  <span
                    className="h-3 w-3 shrink-0 rounded-full border border-white/30"
                    style={{ backgroundColor: variant.recommendedAccentHex }}
                    title={`Cor sugerida: ${variant.recommendedAccentHex}`}
                  />
                </div>
                <p className="mt-2 line-clamp-2 text-xs font-extrabold tracking-tight text-white">
                  {variant.headline}
                </p>
                <p className="mt-1 text-[10px] font-semibold text-slate-400 uppercase">
                  {variant.badgeText}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Seletor de Fundo */}
      <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">Fundo da Thumbnail</h3>
            <p className="text-[11px] text-slate-400">
              {hasActiveBackdrop ? `Ativo: ${activeBackdropLabel}` : 'Gradiente cinematográfico dark (padrão)'}
            </p>
          </div>
          {hasActiveBackdrop && (
            <button
              type="button"
              onClick={onClearBackdrop}
              className="cursor-pointer rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-400 hover:bg-slate-800 hover:text-red-300"
            >
              Remover imagem
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(
            [
              { id: 'ai_art', label: '🎨 Arte IA' },
              { id: 'video_frame', label: '🎞️ Frame do Vídeo' },
              { id: 'custom_image', label: '🖼️ Upload Local' },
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

        {settings.backdropMode === 'ai_art' && (
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                Modelo de Imagem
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
                  Balanced (Nano Banana 2.1)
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
                  Fast (3.1 Flash Lite)
                </button>
              </div>
            </div>

            <label className="block space-y-1">
              <span className="flex items-center justify-between text-xs font-semibold text-slate-300">
                <span>Prompt Visual da Arte (em inglês, sem texto)</span>
                <span className="font-mono text-[10px] text-slate-500">
                  {activeVariant.imagePrompt.length}/1200
                </span>
              </span>
              <textarea
                rows={3}
                maxLength={1200}
                value={activeVariant.imagePrompt}
                onChange={(e) =>
                  onUpdateVariant(activeVariant.id, { imagePrompt: e.target.value })
                }
                placeholder="Descreva a cena cinematográfica sem letras ou marcas d'água..."
                className="w-full resize-y rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs leading-relaxed text-slate-100 outline-none focus:border-orange-500"
              />
            </label>

            <button
              type="button"
              disabled={generatingImage}
              onClick={onGenerateAiImage}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 px-4 py-2.5 text-xs font-extrabold text-white shadow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {generatingImage ? 'Gerando arte cinematográfica...' : '🎨 Gerar Arte de Fundo IA'}
            </button>
          </div>
        )}

        {settings.backdropMode === 'video_frame' && (
          <div className="space-y-2.5 pt-1">
            <p className="text-xs leading-relaxed text-slate-400">
              Captura o frame exato da timeline atual do preview do vídeo{' '}
              <strong className="text-slate-200">sem textos nem card por cima</strong>. Vídeos
              externos sem CORS fazem fallback automático para o loop procedural.
            </p>
            <button
              type="button"
              onClick={onCaptureVideoFrame}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-4 py-2.5 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/25"
            >
              🎞️ Capturar Frame Limpo do Vídeo ({settings.aspectRatio})
            </button>
          </div>
        )}

        {settings.backdropMode === 'custom_image' && (
          <div className="space-y-2.5 pt-1">
            <p className="text-xs text-slate-400">
              Envie uma imagem local (<code className="text-slate-300">PNG</code>,{' '}
              <code className="text-slate-300">JPEG</code> ou{' '}
              <code className="text-slate-300">WEBP</code>) para usar como fundo da thumbnail.
            </p>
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
              📁 Selecionar Imagem Local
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
      </div>

      {/* Editores ao Vivo */}
      <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <h3 className="text-sm font-bold text-white">Textos ao Vivo (Preview Instantâneo)</h3>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="flex items-center justify-between text-xs font-semibold text-slate-300">
              <span>Manchete Principal</span>
              <span className="font-mono text-[10px] text-slate-500">
                {activeVariant.headline.length}/80
              </span>
            </span>
            <input
              type="text"
              maxLength={80}
              value={activeVariant.headline}
              onChange={(e) =>
                onUpdateVariant(activeVariant.id, { headline: e.target.value })
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-100 outline-none focus:border-orange-500"
            />
          </label>

          <label className="block space-y-1">
            <span className="flex items-center justify-between text-xs font-semibold text-slate-300">
              <span>Palavra de Destaque</span>
              <span className="font-mono text-[10px] text-slate-500">
                {activeVariant.highlightWord.length}/40
              </span>
            </span>
            <input
              type="text"
              maxLength={40}
              value={activeVariant.highlightWord}
              onChange={(e) =>
                onUpdateVariant(activeVariant.id, { highlightWord: e.target.value })
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-amber-300 outline-none focus:border-orange-500"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="flex items-center justify-between text-xs font-semibold text-slate-300">
            <span>Selo / Badge do Topo</span>
            <span className="font-mono text-[10px] text-slate-500">
              {activeVariant.badgeText.length}/36
            </span>
          </span>
          <input
            type="text"
            maxLength={36}
            value={activeVariant.badgeText}
            onChange={(e) =>
              onUpdateVariant(activeVariant.id, { badgeText: e.target.value })
            }
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-100 outline-none focus:border-orange-500"
          />
        </label>

        <label className="block space-y-1">
          <span className="flex items-center justify-between text-xs font-semibold text-slate-300">
            <span>Subtexto / Gancho do Card</span>
            <span className="font-mono text-[10px] text-slate-500">
              {activeVariant.subtext.length}/120
            </span>
          </span>
          <textarea
            rows={2}
            maxLength={120}
            value={activeVariant.subtext}
            onChange={(e) =>
              onUpdateVariant(activeVariant.id, { subtext: e.target.value })
            }
            className="w-full resize-none rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs leading-relaxed text-slate-100 outline-none focus:border-orange-500"
          />
        </label>
      </div>

      {/* Presets de Layout */}
      <div className="space-y-2.5">
        <h3 className="text-sm font-bold text-white">Layout da Thumbnail</h3>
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
                    : 'border-slate-800 bg-slate-950/60 hover:border-slate-600'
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

      {/* Ajustes Visuais (Cor, Tema, Sliders, Toggles) */}
      <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              Cor de Destaque
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {ACCENT_COLOR_OPTIONS.map((color) => (
                <button
                  key={color.hex}
                  type="button"
                  onClick={() => onUpdateSettings({ accentColor: color.hex })}
                  className={`cursor-pointer rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                    settings.accentColor.toLowerCase() === color.hex.toLowerCase()
                      ? 'border-white bg-slate-800 text-white'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span
                    className={`mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle ${color.dotClass}`}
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
                  className={`cursor-pointer rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                    settings.accentColor.toLowerCase() ===
                    activeVariant.recommendedAccentHex.toLowerCase()
                      ? 'border-white bg-slate-800 text-white'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span
                    className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle"
                    style={{ backgroundColor: activeVariant.recommendedAccentHex }}
                  />
                  IA
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              Tema do Card Reddit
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-300">Inclinação do Card</span>
              <span className="font-mono text-orange-400">
                {settings.cardTiltDeg > 0 ? `+${settings.cardTiltDeg}` : settings.cardTiltDeg}°
              </span>
            </div>
            <input
              type="range"
              min={-6}
              max={6}
              step={0.5}
              value={settings.cardTiltDeg}
              onChange={(e) =>
                onUpdateSettings({ cardTiltDeg: Number(e.target.value) })
              }
              className="w-full cursor-pointer accent-orange-500"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-300">Escurecimento do Fundo</span>
              <span className="font-mono text-orange-400">
                {Math.round(settings.dimOverlay * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={85}
              step={1}
              value={Math.round(settings.dimOverlay * 100)}
              onChange={(e) =>
                onUpdateSettings({ dimOverlay: Number(e.target.value) / 100 })
              }
              className="w-full cursor-pointer accent-orange-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 select-none">
            <input
              type="checkbox"
              checked={settings.showRedditCard}
              onChange={(e) =>
                onUpdateSettings({ showRedditCard: e.target.checked })
              }
              className="h-3.5 w-3.5 cursor-pointer accent-orange-500"
            />
            <span>Exibir Card do Reddit</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 select-none">
            <input
              type="checkbox"
              checked={settings.showTensionGlow}
              onChange={(e) =>
                onUpdateSettings({ showTensionGlow: e.target.checked })
              }
              className="h-3.5 w-3.5 cursor-pointer accent-orange-500"
            />
            <span>Brilho Direcional de Tensão</span>
          </label>
        </div>
      </div>

      {/* Exportação PNG / JPG */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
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
  );
}
