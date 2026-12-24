import type { AspectRatio, ScriptLanguage, TensionLevel } from '../../types/studio.types';

export type QuickProductionStepId = 'script' | 'concepts' | 'tts' | 'backdrop';
export type QuickProductionStepStatus = 'idle' | 'running' | 'done' | 'error';

export interface QuickProductionSelection {
  script: boolean;
  concepts: boolean;
  tts: boolean;
  backdrop: boolean;
}

export interface QuickProductionStepState {
  id: QuickProductionStepId;
  label: string;
  status: QuickProductionStepStatus;
  errorMessage?: string;
}

interface QuickProductionBarProps {
  selection: QuickProductionSelection;
  onToggleStep: (stepId: QuickProductionStepId) => void;
  steps: QuickProductionStepState[];
  isRunning: boolean;
  onRun: () => void;
  activeSummary: {
    subreddit: string;
    aspectRatio: AspectRatio;
    tensionLabel: string;
    language: ScriptLanguage;
    tensionLevel: TensionLevel;
  };
  disabled?: boolean;
}

const STEP_CHECKBOXES: Array<{ id: QuickProductionStepId; label: string }> = [
  { id: 'script', label: 'Roteiro IA' },
  { id: 'concepts', label: '3 Conceitos de Thumbnail' },
  { id: 'tts', label: 'Voz Gemini TTS' },
  { id: 'backdrop', label: 'Arte de Fundo IA' },
];

function getStatusClasses(status: QuickProductionStepStatus): string {
  switch (status) {
    case 'running':
      return 'border-amber-500/50 bg-amber-500/15 text-amber-300';
    case 'done':
      return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
    case 'error':
      return 'border-red-500/40 bg-red-500/15 text-red-300';
    case 'idle':
    default:
      return 'border-slate-700/80 bg-slate-900/70 text-slate-400';
  }
}

function getStatusSymbol(status: QuickProductionStepStatus): string {
  switch (status) {
    case 'running':
      return '⏳';
    case 'done':
      return '✓';
    case 'error':
      return '!';
    case 'idle':
    default:
      return '•';
  }
}

export function QuickProductionBar({
  selection,
  onToggleStep,
  steps,
  isRunning,
  onRun,
  activeSummary,
  disabled = false,
}: QuickProductionBarProps) {
  const hasAnySelected =
    selection.script || selection.concepts || selection.tts || selection.backdrop;
  const visibleSteps = steps.filter((step) => step.status !== 'idle');
  const failedSteps = steps.filter((step) => step.status === 'error' && step.errorMessage);

  return (
    <section className="rounded-2xl border border-slate-800 bg-gradient-to-r from-slate-900/95 via-slate-900/90 to-slate-950/95 p-4 shadow-xl shadow-black/25">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Título + filtros herdados */}
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-extrabold tracking-tight text-white">
              ⚡ Produção Rápida (1 Clique)
            </h2>
            <span className="rounded-full border border-slate-700 bg-slate-950/80 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
              {activeSummary.subreddit || 'r/stories'}
            </span>
            <span className="rounded-full border border-slate-700 bg-slate-950/80 px-2 py-0.5 text-[10px] font-semibold text-orange-300">
              {activeSummary.aspectRatio}
            </span>
            <span className="rounded-full border border-slate-700 bg-slate-950/80 px-2 py-0.5 text-[10px] font-semibold text-cyan-300">
              {activeSummary.language.toUpperCase()}
            </span>
            <span className="rounded-full border border-slate-700 bg-slate-950/80 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
              {activeSummary.tensionLabel}
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Dispare em sequência usando os filtros ativos do vídeo. Se uma etapa falhar, o que já
            foi gerado permanece salvo.
          </p>
        </div>

        {/* Checkboxes + CTA */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {STEP_CHECKBOXES.map((item) => {
              const checked = selection[item.id];
              return (
                <label
                  key={item.id}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition select-none ${
                    checked
                      ? 'border-orange-500/50 bg-orange-500/10 text-orange-200'
                      : 'border-slate-700/80 bg-slate-950/60 text-slate-400 hover:border-slate-600'
                  } ${isRunning ? 'cursor-not-allowed opacity-70' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={isRunning}
                    onChange={() => onToggleStep(item.id)}
                    className="h-3.5 w-3.5 cursor-pointer rounded accent-orange-500"
                  />
                  <span>{item.label}</span>
                </label>
              );
            })}
          </div>

          <button
            type="button"
            disabled={disabled || isRunning || !hasAnySelected}
            onClick={onRun}
            className="flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 px-4 py-2 text-xs font-extrabold text-white shadow-lg shadow-orange-950/40 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isRunning ? 'Produzindo...' : '⚡ Produzir Tudo'}
          </button>
        </div>
      </div>

      {/* Status em tempo real */}
      {visibleSteps.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3">
          {steps.map((step) => (
            <span
              key={step.id}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${getStatusClasses(step.status)}`}
            >
              <span className={step.status === 'running' ? 'animate-pulse' : ''}>
                {getStatusSymbol(step.status)}
              </span>
              <span>{step.label}</span>
            </span>
          ))}
        </div>
      )}

      {/* Erros individuais por etapa */}
      {failedSteps.length > 0 && (
        <div className="mt-2.5 space-y-1.5">
          {failedSteps.map((step) => (
            <div
              key={`${step.id}-error`}
              className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-300"
            >
              <strong className="text-red-200">{step.label}:</strong> {step.errorMessage}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
