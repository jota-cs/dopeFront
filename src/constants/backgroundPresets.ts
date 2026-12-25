import type {
  BackgroundPresetOption,
  CustomExternalBgPreset,
  GeneratedStudioScript,
  GsapAnimationStyle,
  RedditStoryItem,
  ScriptPhase,
  TargetDuration,
  TensionLevel,
  ThumbnailConceptVariant,
  ThumbnailLayoutPreset,
  VoiceOption,
} from '../types/studio.types';

export const CUSTOM_BG_PRESETS_STORAGE_KEY = '@GeraEntretenimento:bgPresets';

export const PROCEDURAL_BACKGROUND_PRESETS: BackgroundPresetOption[] = [
  {
    id: 'minecraft_blocks',
    name: 'Blocos Parkour 3D / Voxel Flow',
    subtitle: 'Trilha de blocos em perspectiva infinita — zero CORS, exporta 100% offline.',
    badge: 'Parkour',
    accentGradient: 'from-emerald-500/30 via-sky-500/20 to-slate-900',
  },
  {
    id: 'neon_runner',
    name: 'Subway Neon Runner',
    subtitle: 'Pista synthwave 3D com trilhos de luz e arcos de energia em alta velocidade.',
    badge: 'Synthwave',
    accentGradient: 'from-fuchsia-500/30 via-cyan-500/20 to-slate-950',
  },
  {
    id: 'amber_particles',
    name: 'Partículas Hipnóticas Dark',
    subtitle: 'Ondas atmosféricas e faíscas âmbar para histórias de suspense e mistério.',
    badge: 'Suspense',
    accentGradient: 'from-amber-500/30 via-orange-600/20 to-zinc-950',
  },
];

export interface GsapAnimationOption {
  id: GsapAnimationStyle;
  name: string;
  description: string;
  badge: string;
}

export const GSAP_ANIMATION_OPTIONS: GsapAnimationOption[] = [
  {
    id: 'pop_dynamic',
    name: 'Pop Dinâmico (TikTok/Shorts)',
    description: 'Entradas elásticas (back.out) e destaque vibrante palavra por palavra.',
    badge: 'Viral',
  },
  {
    id: 'editorial_smooth',
    name: 'Editorial Suave (Glassmorphism)',
    description: 'Transições elegantes (power3.out) e leitura confortável em card fosco.',
    badge: 'Glass',
  },
  {
    id: 'kinetic_tension',
    name: 'Tensão Cinética (Zoom & Impacto)',
    description: 'Push de câmera sutil nas fases de tensão/clímax e pop intenso nas palavras.',
    badge: 'Drama',
  },
];

export const GEMINI_VOICE_OPTIONS: VoiceOption[] = [
  {
    name: 'Algenib',
    label: 'Algenib',
    profile: 'Rouca e intensa, ótima para tensão crescente',
    recommendedFor: 'Mistério, suspense e terror',
    genderLabel: 'Grave',
  },
  {
    name: 'Enceladus',
    label: 'Enceladus',
    profile: 'Sussurrada e envolvente, prende nos primeiros 3s',
    recommendedFor: 'Confissões e segredos',
    genderLabel: 'Suave',
  },
  {
    name: 'Fenrir',
    label: 'Fenrir',
    profile: 'Energética, firme e dramática nos clímax',
    recommendedFor: 'Vingança fria e confrontos',
    genderLabel: 'Expressiva',
  },
  {
    name: 'Kore',
    label: 'Kore',
    profile: 'Clara, direta e confiante para leitura de card',
    recommendedFor: 'Dramas cotidianos e AITA',
    genderLabel: 'Neutra',
  },
  {
    name: 'Charon',
    label: 'Charon',
    profile: 'Séria e documental com ótima dicção',
    recommendedFor: 'Investigações e BORU',
    genderLabel: 'Grave',
  },
  {
    name: 'Sulafat',
    label: 'Sulafat',
    profile: 'Acolhedora mas firme nas viradas emocionais',
    recommendedFor: 'Desabafos e relacionamentos',
    genderLabel: 'Suave',
  },
  {
    name: 'Zephyr',
    label: 'Zephyr',
    profile: 'Brilhante, rápida e dinâmica para Shorts',
    recommendedFor: 'ULPT e histórias curtas',
    genderLabel: 'Expressiva',
  },
  {
    name: 'Puck',
    label: 'Puck',
    profile: 'Irônica e viva, excelente para compliance malicioso',
    recommendedFor: 'Vingança cômica e reviravoltas',
    genderLabel: 'Expressiva',
  },
];

export const ACCENT_COLOR_OPTIONS: Array<{ hex: string; label: string; dotClass: string }> = [
  { hex: '#FF4500', label: 'Reddit Orange', dotClass: 'bg-[#FF4500]' },
  { hex: '#FACC15', label: 'Amarelo Viral', dotClass: 'bg-[#FACC15]' },
  { hex: '#22D3EE', label: 'Ciano Neon', dotClass: 'bg-[#22D3EE]' },
  { hex: '#A855F7', label: 'Roxo Elétrico', dotClass: 'bg-[#A855F7]' },
];

export const DURATION_OPTIONS: Array<{ id: TargetDuration; label: string; hint: string }> = [
  { id: 'short_60', label: '60s', hint: 'Shorts / TikTok' },
  { id: 'medium_120', label: '2 min', hint: 'Reels longo' },
  { id: 'long_180', label: '3 min', hint: 'YouTube / Storytime' },
];

export const TENSION_OPTIONS: Array<{ id: TensionLevel; label: string; hint: string }> = [
  { id: 'high_suspense', label: 'Alto Suspense', hint: 'Pausas tensas e mistério' },
  { id: 'explosive_drama', label: 'Drama Explosivo', hint: 'Confronto e reviravolta' },
  { id: 'cold_revenge', label: 'Vingança Fria', hint: 'Cínico e calculado' },
  { id: 'mystery_creep', label: 'Arrepio / Creepypasta', hint: 'Clima sombrio e lento' },
];

export const PHASE_LABELS: Record<ScriptPhase, string> = {
  hook: 'Gancho',
  setup: 'Contexto',
  tension: 'Tensão',
  climax: 'Clímax',
  cta: 'CTA',
};

export function loadCustomExternalBgPresets(): CustomExternalBgPreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_BG_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is CustomExternalBgPreset => {
      if (typeof item !== 'object' || item === null) return false;
      const record = item as Record<string, unknown>;
      return (
        typeof record.id === 'string' &&
        typeof record.label === 'string' &&
        typeof record.url === 'string' &&
        typeof record.createdAt === 'string'
      );
    });
  } catch {
    return [];
  }
}

export function saveCustomExternalBgPreset(label: string, url: string): CustomExternalBgPreset[] {
  const existing = loadCustomExternalBgPresets();
  const nextPreset: CustomExternalBgPreset = {
    id: `bg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    label: label.trim() || 'Vídeo Externo',
    url: url.trim(),
    createdAt: new Date().toISOString(),
  };
  const updated = [nextPreset, ...existing.filter((p) => p.url !== nextPreset.url)].slice(0, 12);
  try {
    localStorage.setItem(CUSTOM_BG_PRESETS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignora caso localStorage esteja indisponível/cheio.
  }
  return updated;
}

export function removeCustomExternalBgPreset(id: string): CustomExternalBgPreset[] {
  const updated = loadCustomExternalBgPresets().filter((p) => p.id !== id);
  try {
    localStorage.setItem(CUSTOM_BG_PRESETS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignora caso localStorage esteja indisponível.
  }
  return updated;
}

export const SAMPLE_REDDIT_POST: RedditStoryItem = {
  id: 'sample_malicious_compliance_01',
  subreddit: 'r/MaliciousCompliance',
  title: 'Meu chefe exigiu que eu respondesse cada e-mail "exatamente como manda o manual". Ele perdeu o maior cliente da empresa em 48 horas.',
  author: 'u/cafe_e_contrato',
  ups: 18400,
  num_comments: 2140,
  permalink: 'https://www.reddit.com/r/MaliciousCompliance/',
  selftext:
    'Trabalho há quatro anos como gerente de contas. Sempre resolvi emergências fora do horário e flexibilidade era o que segurava nosso maior cliente. Quando um diretor novo assumiu, ele me deu uma advertência por escrito por "tomar atalhos sem aprovação formal" e mandou eu seguir o manual de 2018 ao pé da letra. Pedi a ordem por e-mail. Ele mandou com letras maiúsculas. Dois dias depois, às 19h de sexta, o sistema do maior cliente caiu. Pelo manual, qualquer atendimento fora do expediente exigia 3 assinaturas impressas e prazo de 72 horas úteis. Respondi o cliente com o protocolo oficial e fui dormir.',
  top_comments: [
    {
      author: 'u/advogado_do_cafe',
      body: 'Pedir a ordem por e-mail é a regra número 1 da sobrevivência corporativa.',
      ups: 3420,
    },
  ],
};

export const VIDEO_PART_PRESETS = [
  'PARTE 1',
  'PARTE 2',
  'PARTE 3',
  'PARTE FINAL',
  'HISTÓRIA COMPLETA',
  'ATUALIZAÇÃO',
] as const;

export const THUMBNAIL_LAYOUT_OPTIONS: Array<{
  id: ThumbnailLayoutPreset;
  name: string;
  description: string;
}> = [
  {
    id: 'reddit_spotlight',
    name: 'Card Reddit Minimalista',
    description: 'Card limpo e reto do post com subreddit, título claro e tag da parte.',
  },
  {
    id: 'split_drama',
    name: 'Card Glass Translúcido',
    description: 'Painel fosco discreto sobre o fundo em blur, destacando título e parte.',
  },
  {
    id: 'viral_shock',
    name: 'Título Limpo (Sem Card)',
    description: 'Apenas tag do subreddit + parte e o título nítido sobre o fundo em blur.',
  },
];

export const SAMPLE_THUMBNAIL_CONCEPTS: ThumbnailConceptVariant[] = [
  {
    id: 'thumb-1',
    angle: 'shock',
    angleLabel: 'Título Direto',
    headline:
      'Meu diretor exigiu que eu seguisse o contrato ao pé da letra e perdeu nosso maior cliente',
    highlightWord: 'perdeu nosso maior cliente',
    badgeText: 'PARTE 1',
    subtext:
      'Pedi a ordem por e-mail antes do sistema cair na sexta-feira às 19h.',
    layoutPreset: 'reddit_spotlight',
    recommendedAccentHex: '#FF4500',
    imagePrompt:
      'Minimalist atmospheric background of a modern corporate office at night seen through soft depth of field bokeh, subtle warm monitor glow on dark desk, calm clean composition for text overlay, no text, no letters, no watermark',
  },
  {
    id: 'thumb-2',
    angle: 'tension',
    angleLabel: 'Foco no Conflito',
    headline:
      'Fui punido por resolver emergências fora do horário, então segui o manual de 2018 sem exceções',
    highlightWord: 'manual de 2018',
    badgeText: 'HISTÓRIA COMPLETA',
    subtext:
      'Três assinaturas em papel e 72 horas úteis para atender o maior cliente.',
    layoutPreset: 'split_drama',
    recommendedAccentHex: '#FACC15',
    imagePrompt:
      'Softly blurred moody executive desk with a closed binder and warm desk lamp light in a quiet dark room, shallow depth of field, clean minimalist background aesthetic, no text, no letters, no watermark',
  },
  {
    id: 'thumb-3',
    angle: 'mystery',
    angleLabel: 'Curiosidade Limpa',
    headline:
      'O e-mail em letras maiúsculas do novo diretor que custou um contrato milionário em 48 horas',
    highlightWord: '',
    badgeText: 'PARTE FINAL',
    subtext:
      'Quando o servidor caiu na sexta à noite, apenas respondi com o protocolo oficial.',
    layoutPreset: 'viral_shock',
    recommendedAccentHex: '#22D3EE',
    imagePrompt:
      'Calm dark city skyline viewed through rain-softened office glass at night, gentle cyan bokeh lights, minimalist atmospheric backdrop, shallow depth of field, no text, no letters, no watermark',
  },
];

export const SAMPLE_STUDIO_SCRIPT: GeneratedStudioScript = {
  title: 'O manual de 2018 que custou o maior cliente',
  archetype: 'revenge',
  suggestedVoice: 'Fenrir',
  ttsStyleInstruction:
    'Narre em português brasileiro com tom firme, irônico e tensão crescente, fazendo pausas curtas antes das viradas.',
  redditCard: {
    subreddit: 'r/MaliciousCompliance',
    author: 'u/cafe_e_contrato',
    upsLabel: '18.4k',
    commentsLabel: '2.1k',
    hookTitle:
      'Meu chefe exigiu que eu seguisse o manual "ao pé da letra". Em 48 horas ele perdeu o maior cliente.',
  },
  segments: [
    {
      id: 'seg_hook',
      phase: 'hook',
      displayText:
        'Meu chefe exigiu que eu seguisse o manual "ao pé da letra". Em 48 horas ele perdeu o maior cliente.',
      ttsTranscript:
        'Meu chefe exigiu que eu seguisse o manual ao pé da letra... Em 48 horas, ele perdeu o maior cliente da empresa!',
      estimatedDurationSec: 6.5,
    },
    {
      id: 'seg_setup',
      phase: 'setup',
      displayText:
        'Por quatro anos eu segurei nossa maior conta resolvendo crises fora do horário. Mas o diretor novo resolveu me punir por "atalhos".',
      ttsTranscript:
        'Por quatro anos, eu segurei nossa maior conta resolvendo crises fora do horário. Mas um diretor novo resolveu me dar advertência por usar atalhos.',
      estimatedDurationSec: 8,
    },
    {
      id: 'seg_tension',
      phase: 'tension',
      displayText:
        'Então eu pedi a ordem por e-mail. Ele respondeu em letras maiúsculas: siga cada linha do manual de 2018, sem exceções.',
      ttsTranscript:
        'Então eu fiz a única coisa inteligente: pedi a ordem por e-mail. Ele respondeu em letras maiúsculas: siga cada linha do manual de 2018, sem exceções.',
      estimatedDurationSec: 8.5,
    },
    {
      id: 'seg_climax',
      phase: 'climax',
      displayText:
        'Na sexta às 19h o sistema do cliente caiu. Pelo manual, exigia três assinaturas em papel e 72 horas úteis. Enviei o protocolo e desliguei o celular.',
      ttsTranscript:
        'Na sexta às sete da noite, o sistema do cliente caiu! Pelo manual, eu precisava de três assinaturas em papel e setenta e duas horas úteis. Enviei o protocolo oficial... e fui dormir.',
      estimatedDurationSec: 9.5,
    },
    {
      id: 'seg_cta',
      phase: 'cta',
      displayText:
        'Na segunda de manhã, o cliente cancelou o contrato. Quem deveria ser demitido nessa história? Comenta aí!',
      ttsTranscript:
        'Na segunda de manhã, o cliente cancelou o contrato milionário. Diz aí: eu errei ou só obedeci?',
      estimatedDurationSec: 6,
    },
  ],
  thumbnailConcepts: SAMPLE_THUMBNAIL_CONCEPTS,
};
