import type {
  AspectRatio,
  BackgroundConfig,
  GeneratedStudioScript,
  ProceduralPresetId,
  RedditCardTheme,
  VisualReadingMode,
} from '../../types/studio.types';
import {
  getTimelineSnapshot,
  type TimedSegment,
  type TimedWord,
} from '../../utils/timelineSync';

export interface CanvasRenderParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  aspectRatio: AspectRatio;
  script: GeneratedStudioScript;
  timedSegments: TimedSegment[];
  currentTimeSec: number;
  visualMode: VisualReadingMode;
  cardTheme: RedditCardTheme;
  accentColor: string;
  background: BackgroundConfig;
  backgroundVideoEl: HTMLVideoElement | null;
  onCorsFallback?: () => void;
}

const FONT_STACK = '"Inter", "Segoe UI", "Roboto", "Helvetica Neue", Arial, sans-serif';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCoverVideo(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  width: number,
  height: number,
): boolean {
  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return false;
  }
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const scale = Math.max(width / vw, height / vh);
  const drawW = vw * scale;
  const drawH = vh * scale;
  const offsetX = (width - drawW) / 2;
  const offsetY = (height - drawH) / 2;

  ctx.drawImage(video, offsetX, offsetY, drawW, drawH);
  // Testa leitura de 1px apenas para detectar taint CORS em URLs externas
  ctx.getImageData(0, 0, 1, 1);
  return true;
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function drawMinecraftBlocksBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number,
): void {
  const horizonY = height * 0.42;

  // Céu atmosférico estilizado
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
  skyGrad.addColorStop(0, '#0c1f3d');
  skyGrad.addColorStop(0.55, '#1e4e79');
  skyGrad.addColorStop(1, '#58b4c9');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, horizonY);

  // Sol quadrado estilo voxel
  const sunSize = Math.min(width, height) * 0.11;
  ctx.save();
  ctx.fillStyle = 'rgba(255, 241, 175, 0.92)';
  ctx.shadowColor = 'rgba(255, 214, 102, 0.7)';
  ctx.shadowBlur = sunSize * 0.6;
  ctx.fillRect(width * 0.5 - sunSize / 2, horizonY - sunSize * 1.45, sunSize, sunSize);
  ctx.restore();

  // Nuvens blocadas passando devagar
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  for (let i = 0; i < 6; i += 1) {
    const cloudW = width * (0.16 + seededRand(i + 2) * 0.14);
    const cloudH = height * (0.022 + seededRand(i + 8) * 0.015);
    const speed = 18 + seededRand(i + 15) * 14;
    const x = ((seededRand(i + 1) * (width + cloudW * 2) + t * speed) % (width + cloudW * 2)) - cloudW;
    const y = height * (0.06 + seededRand(i + 21) * 0.25);
    ctx.fillRect(x, y, cloudW, cloudH);
    ctx.fillRect(x + cloudW * 0.18, y - cloudH * 0.55, cloudW * 0.55, cloudH * 0.6);
  }

  // Fundo inferior em profundidade
  const groundGrad = ctx.createLinearGradient(0, horizonY, 0, height);
  groundGrad.addColorStop(0, '#10283f');
  groundGrad.addColorStop(0.25, '#0b1829');
  groundGrad.addColorStop(1, '#050a12');
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, horizonY, width, height - horizonY);

  // Blocos de parkour 3D em perspectiva infinita
  const vpX = width / 2 + Math.sin(t * 0.55) * (width * 0.06);
  const vpY = horizonY;
  const speed = 2.6;
  const totalBlocks = 20;
  const maxDepth = 18;
  const bob = Math.sin(t * 5.2) * (height * 0.008);

  const palette = [
    { top: '#4ade80', left: '#15803d', right: '#166534' }, // grama esmeralda
    { top: '#38bdf8', left: '#0284c7', right: '#0369a1' }, // diamante
    { top: '#facc15', left: '#ca8a04', right: '#a16207' }, // ouro
    { top: '#cbd5e1', left: '#64748b', right: '#475569' }, // pedra clara
    { top: '#fb923c', left: '#c2410c', right: '#9a3412' }, // terracota
  ];

  const blocks: Array<{ z: number; lane: number; colorIdx: number }> = [];
  for (let i = 0; i < totalBlocks; i += 1) {
    const worldIndex = Math.floor(t * speed) + (totalBlocks - i);
    const z = worldIndex - t * speed + 0.5;
    if (z <= 0.35 || z > maxDepth) continue;
    const laneRand = seededRand(worldIndex * 1.37);
    const lane = (laneRand - 0.5) * 3.1;
    const colorIdx = Math.abs(worldIndex) % palette.length;
    blocks.push({ z, lane, colorIdx });
  }

  // Desenha de trás para frente
  blocks.sort((a, b) => b.z - a.z);

  const fov = Math.min(width, height) * 0.92;
  const blockWorldW = 1.45;
  const blockWorldH = 0.65;
  const blockWorldD = 1.25;
  const camY = 2.35;

  for (const b of blocks) {
    const pNear = fov / Math.max(0.25, b.z);
    const pFar = fov / Math.max(0.25, b.z + blockWorldD);

    const x1N = vpX + (b.lane - blockWorldW / 2) * pNear;
    const x2N = vpX + (b.lane + blockWorldW / 2) * pNear;
    const yTopN = vpY + camY * pNear + bob;
    const yBotN = yTopN + blockWorldH * pNear;

    const x1F = vpX + (b.lane - blockWorldW / 2) * pFar;
    const x2F = vpX + (b.lane + blockWorldW / 2) * pFar;
    const yTopF = vpY + camY * pFar + bob;

    const fade = Math.max(0.15, Math.min(1, 1 - b.z / maxDepth));
    const col = palette[b.colorIdx];

    ctx.save();
    ctx.globalAlpha = fade;

    // Face superior
    ctx.beginPath();
    ctx.moveTo(x1F, yTopF);
    ctx.lineTo(x2F, yTopF);
    ctx.lineTo(x2N, yTopN);
    ctx.lineTo(x1N, yTopN);
    ctx.closePath();
    ctx.fillStyle = col.top;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = Math.max(1, pNear * 0.014);
    ctx.stroke();

    // Face frontal
    ctx.fillStyle = col.left;
    ctx.fillRect(x1N, yTopN, x2N - x1N, yBotN - yTopN);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.strokeRect(x1N, yTopN, x2N - x1N, yBotN - yTopN);

    // Detalhe voxel lateral
    ctx.fillStyle = col.right;
    ctx.fillRect(x1N, yTopN + (yBotN - yTopN) * 0.25, x2N - x1N, (yBotN - yTopN) * 0.75);

    ctx.restore();
  }

  // Brilho lateral sutil nas bordas
  const hazeGrad = ctx.createLinearGradient(0, horizonY - 60, 0, horizonY + 120);
  hazeGrad.addColorStop(0, 'rgba(88, 180, 201, 0)');
  hazeGrad.addColorStop(0.5, 'rgba(88, 180, 201, 0.25)');
  hazeGrad.addColorStop(1, 'rgba(11, 24, 41, 0)');
  ctx.fillStyle = hazeGrad;
  ctx.fillRect(0, horizonY - 60, width, 180);
}

function drawNeonRunnerBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number,
): void {
  const horizonY = height * 0.44;
  const vpX = width / 2 + Math.sin(t * 0.7) * (width * 0.04);

  // Céu synthwave
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
  skyGrad.addColorStop(0, '#090218');
  skyGrad.addColorStop(0.55, '#1e0836');
  skyGrad.addColorStop(1, '#581c87');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, horizonY);

  // Estrelas
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  for (let i = 0; i < 42; i += 1) {
    const sx = seededRand(i * 3.1) * width;
    const sy = seededRand(i * 7.3) * horizonY * 0.85;
    const sr = 1 + seededRand(i * 2.7) * 2.2;
    const twinkle = 0.45 + 0.55 * Math.sin(t * 2 + i);
    ctx.globalAlpha = twinkle * 0.75;
    ctx.fillRect(sx, sy, sr, sr);
  }
  ctx.globalAlpha = 1;

  // Sol retro fatiado
  const sunRadius = Math.min(width, height) * 0.14;
  const sunY = horizonY - sunRadius * 0.35;
  ctx.save();
  ctx.beginPath();
  ctx.arc(width / 2, sunY, sunRadius, 0, Math.PI * 2);
  ctx.clip();
  const sunGrad = ctx.createLinearGradient(0, sunY - sunRadius, 0, sunY + sunRadius);
  sunGrad.addColorStop(0, '#fde047');
  sunGrad.addColorStop(0.5, '#fb7185');
  sunGrad.addColorStop(1, '#a855f7');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(width / 2 - sunRadius, sunY - sunRadius, sunRadius * 2, sunRadius * 2);
  ctx.fillStyle = '#2d0a4e';
  for (let s = 0; s < 6; s += 1) {
    const sliceY = sunY + sunRadius * (0.05 + s * 0.15);
    ctx.fillRect(width / 2 - sunRadius, sliceY, sunRadius * 2, 4 + s * 3.5);
  }
  ctx.restore();

  // Piso escuro neon
  const floorGrad = ctx.createLinearGradient(0, horizonY, 0, height);
  floorGrad.addColorStop(0, '#2e064a');
  floorGrad.addColorStop(0.3, '#0b0520');
  floorGrad.addColorStop(1, '#04020c');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, horizonY, width, height - horizonY);

  // Linhas longitudinais da pista
  ctx.save();
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
  ctx.lineWidth = 2.5;
  for (let lane = -8; lane <= 8; lane += 1) {
    const bottomX = vpX + lane * (width * 0.16);
    ctx.beginPath();
    ctx.moveTo(vpX, horizonY);
    ctx.lineTo(bottomX, height);
    ctx.stroke();
  }

  // Linhas horizontais em perspectiva (movimento)
  const scroll = (t * 2.2) % 1;
  for (let i = 0; i < 18; i += 1) {
    const depth = (i + scroll) / 18;
    const persp = depth * depth;
    const y = horizonY + persp * (height - horizonY);
    ctx.strokeStyle = `rgba(232, 121, 249, ${0.15 + persp * 0.75})`;
    ctx.lineWidth = 1.2 + persp * 3.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Arcos neon passando pela câmera
  const archCount = 6;
  const archSpeed = 1.25;
  for (let i = 0; i < archCount; i += 1) {
    const p = ((i / archCount) + t * archSpeed * 0.35) % 1;
    const scale = 0.08 + p * p * 1.45;
    const archW = width * 0.9 * scale;
    const archH = height * 0.55 * scale;
    const cx = vpX;
    const baseY = horizonY + (height - horizonY) * (p * p * 1.05);
    ctx.strokeStyle = i % 2 === 0
      ? `rgba(34, 211, 238, ${Math.min(0.85, p * 1.1)})`
      : `rgba(232, 121, 249, ${Math.min(0.85, p * 1.1)})`;
    ctx.lineWidth = Math.max(2, scale * 7);
    ctx.beginPath();
    ctx.moveTo(cx - archW / 2, baseY);
    ctx.lineTo(cx - archW / 2, baseY - archH);
    ctx.lineTo(cx + archW / 2, baseY - archH);
    ctx.lineTo(cx + archW / 2, baseY);
    ctx.stroke();
  }

  // Linha do horizonte brillante
  ctx.strokeStyle = '#f472b6';
  ctx.shadowColor = '#e879f9';
  ctx.shadowBlur = 24;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(width, horizonY);
  ctx.stroke();
  ctx.restore();
}

function drawAmberParticlesBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number,
): void {
  // Base atmosférica escura com brilho âmbar pulsante
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#09090b');
  bgGrad.addColorStop(0.5, '#18100a');
  bgGrad.addColorStop(1, '#050507');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  const glowX = width * (0.5 + Math.sin(t * 0.25) * 0.16);
  const glowY = height * (0.48 + Math.cos(t * 0.2) * 0.12);
  const radGrad = ctx.createRadialGradient(glowX, glowY, 0, glowX, glowY, Math.max(width, height) * 0.65);
  radGrad.addColorStop(0, 'rgba(245, 158, 11, 0.22)');
  radGrad.addColorStop(0.45, 'rgba(180, 83, 9, 0.08)');
  radGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = radGrad;
  ctx.fillRect(0, 0, width, height);

  // Ondas suaves hipnóticas
  ctx.save();
  for (let w = 0; w < 5; w += 1) {
    ctx.beginPath();
    const baseY = height * (0.28 + w * 0.14);
    ctx.moveTo(0, baseY);
    for (let x = 0; x <= width; x += 36) {
      const y =
        baseY +
        Math.sin(x * 0.006 + t * (0.7 + w * 0.12) + w * 1.4) * (height * 0.032) +
        Math.cos(x * 0.011 - t * 0.45) * (height * 0.014);
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = `rgba(251, 191, 36, ${0.07 + w * 0.02})`;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.restore();

  // Partículas âmbar/douradas flutuando para cima com bokeh
  const count = 68;
  for (let i = 0; i < count; i += 1) {
    const speed = 0.025 + seededRand(i + 4) * 0.065;
    const xBase = seededRand(i * 1.7) * width;
    const drift = Math.sin(t * (0.5 + seededRand(i + 9) * 0.9) + i) * 32;
    const x = xBase + drift;
    const y = height - (((seededRand(i * 2.3) + t * speed) % 1.15) * height) + height * 0.05;
    const radius = 2 + seededRand(i * 5.1) * (i % 7 === 0 ? 18 : 6);
    const alpha = (i % 7 === 0 ? 0.18 : 0.48) * (0.5 + 0.5 * Math.sin(t * 1.8 + i));

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle =
      i % 3 === 0
        ? `rgba(251, 146, 60, ${alpha})`
        : `rgba(250, 204, 21, ${alpha})`;
    ctx.fill();
  }
}

export function drawProceduralBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  preset: ProceduralPresetId,
  t: number,
): void {
  switch (preset) {
    case 'minecraft_blocks':
      drawMinecraftBlocksBackground(ctx, width, height, t);
      break;
    case 'neon_runner':
      drawNeonRunnerBackground(ctx, width, height, t);
      break;
    case 'amber_particles':
      drawAmberParticlesBackground(ctx, width, height, t);
      break;
  }
}

function wrapWordsIntoLines(
  ctx: CanvasRenderingContext2D,
  words: string[],
  maxWidth: number,
): Array<{ words: Array<{ text: string; globalIndex: number }>; lineWidth: number }> {
  const spaceW = ctx.measureText(' ').width;
  const lines: Array<{ words: Array<{ text: string; globalIndex: number }>; lineWidth: number }> = [];

  let currentWords: Array<{ text: string; globalIndex: number }> = [];
  let currentWidth = 0;

  words.forEach((word, index) => {
    const ww = ctx.measureText(word).width;
    const candidateWidth = currentWords.length === 0 ? ww : currentWidth + spaceW + ww;
    if (currentWords.length > 0 && candidateWidth > maxWidth) {
      lines.push({ words: currentWords, lineWidth: currentWidth });
      currentWords = [{ text: word, globalIndex: index }];
      currentWidth = ww;
    } else {
      currentWords.push({ text: word, globalIndex: index });
      currentWidth = candidateWidth;
    }
  });

  if (currentWords.length > 0) {
    lines.push({ words: currentWords, lineWidth: currentWidth });
  }

  return lines;
}

function drawRedditLogo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#FF4500';
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${Math.round(radius * 1.08)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('r/', cx, cy + 1);
  ctx.restore();
}

function drawHookRedditCard(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  aspectRatio: AspectRatio,
  script: GeneratedStudioScript,
  cardTheme: RedditCardTheme,
  accentColor: string,
  words: TimedWord[],
  activeWordIndex: number,
): void {
  const isVertical = aspectRatio === '9:16';
  const cardW = isVertical ? width * 0.88 : width * 0.68;
  const padX = isVertical ? 52 : 56;
  const padY = isVertical ? 44 : 40;
  const titleFontSize = isVertical ? 48 : 44;
  const lineHeight = titleFontSize * 1.28;

  ctx.font = `800 ${titleFontSize}px ${FONT_STACK}`;
  const displayWords =
    words.length > 0
      ? words.map((w) => w.text)
      : script.redditCard.hookTitle.split(/\s+/).filter(Boolean);
  const lines = wrapWordsIntoLines(ctx, displayWords, cardW - padX * 2);

  const headerH = isVertical ? 88 : 76;
  const footerH = isVertical ? 76 : 68;
  const contentH = lines.length * lineHeight;
  const cardH = Math.min(height * 0.72, padY * 2 + headerH + contentH + footerH + 24);
  const cardX = (width - cardW) / 2;
  const cardY = (height - cardH) / 2;

  const isDark = cardTheme === 'dark';
  const cardBg = isDark ? 'rgba(17, 19, 24, 0.96)' : 'rgba(255, 255, 255, 0.98)';
  const cardBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.12)';
  const primaryText = isDark ? '#F8FAFC' : '#0F172A';
  const mutedText = isDark ? '#94A3B8' : '#475569';
  const pillBg = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.06)';

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 20;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 34);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.restore();

  // Borda + faixa superior de destaque sutil
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 34);
  ctx.strokeStyle = cardBorder;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Cabeçalho
  const logoR = isVertical ? 30 : 26;
  const logoX = cardX + padX + logoR;
  const logoY = cardY + padY + logoR;
  drawRedditLogo(ctx, logoX, logoY, logoR);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = primaryText;
  ctx.font = `700 ${isVertical ? 30 : 26}px ${FONT_STACK}`;
  ctx.fillText(script.redditCard.subreddit, logoX + logoR + 20, logoY - 4);

  ctx.fillStyle = mutedText;
  ctx.font = `500 ${isVertical ? 24 : 21}px ${FONT_STACK}`;
  ctx.fillText(`Postado por ${script.redditCard.author}`, logoX + logoR + 20, logoY + 26);

  // Badge "Em alta"
  const badgeText = 'EM ALTA';
  ctx.font = `800 ${isVertical ? 20 : 18}px ${FONT_STACK}`;
  const badgeW = ctx.measureText(badgeText).width + 32;
  const badgeH = 38;
  const badgeX = cardX + cardW - padX - badgeW;
  const badgeY = logoY - badgeH / 2;
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 19);
  ctx.fillStyle = accentColor;
  ctx.fill();
  ctx.fillStyle = accentColor.toLowerCase() === '#facc15' ? '#0F172A' : '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + badgeH / 2 + 1);

  // Título revelando/destacando palavra por palavra
  const textStartY = cardY + padY + headerH + titleFontSize * 0.85;
  ctx.font = `800 ${titleFontSize}px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const spaceW = ctx.measureText(' ').width;

  lines.forEach((line, lineIdx) => {
    let cursorX = cardX + padX;
    const baselineY = textStartY + lineIdx * lineHeight;
    line.words.forEach((wordObj) => {
      const isCurrent = wordObj.globalIndex === activeWordIndex;
      const isRevealed = activeWordIndex < 0 || wordObj.globalIndex <= activeWordIndex;
      const wWidth = ctx.measureText(wordObj.text).width;

      if (isCurrent) {
        ctx.save();
        drawRoundedRect(
          ctx,
          cursorX - 8,
          baselineY - titleFontSize * 0.88,
          wWidth + 16,
          titleFontSize * 1.12,
          12,
        );
        ctx.fillStyle = accentColor;
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = accentColor.toLowerCase() === '#facc15' ? '#0F172A' : '#FFFFFF';
      } else {
        ctx.fillStyle = isRevealed
          ? primaryText
          : isDark
            ? 'rgba(248, 250, 252, 0.28)'
            : 'rgba(15, 23, 42, 0.24)';
      }

      ctx.fillText(wordObj.text, cursorX, baselineY);
      cursorX += wWidth + spaceW;
    });
  });

  // Divisor & Rodapé
  const dividerY = cardY + cardH - footerH - 12;
  ctx.strokeStyle = cardBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX + padX, dividerY);
  ctx.lineTo(cardX + cardW - padX, dividerY);
  ctx.stroke();

  const footerCenterY = cardY + cardH - footerH / 2;
  ctx.font = `700 ${isVertical ? 26 : 23}px ${FONT_STACK}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const upLabel = `▲ ${script.redditCard.upsLabel}`;
  const upPillW = ctx.measureText(upLabel).width + 42;
  drawRoundedRect(ctx, cardX + padX, footerCenterY - 24, upPillW, 48, 24);
  ctx.fillStyle = pillBg;
  ctx.fill();
  ctx.fillStyle = '#FF4500';
  ctx.fillText(upLabel, cardX + padX + 21, footerCenterY + 1);

  const commentLabel = `💬 ${script.redditCard.commentsLabel}`;
  const commentPillX = cardX + padX + upPillW + 16;
  const commentPillW = ctx.measureText(commentLabel).width + 42;
  drawRoundedRect(ctx, commentPillX, footerCenterY - 24, commentPillW, 48, 24);
  ctx.fillStyle = pillBg;
  ctx.fill();
  ctx.fillStyle = mutedText;
  ctx.fillText(commentLabel, commentPillX + 21, footerCenterY + 1);

  ctx.textAlign = 'right';
  ctx.fillStyle = mutedText;
  ctx.font = `600 ${isVertical ? 22 : 20}px ${FONT_STACK}`;
  ctx.fillText('Parte 1 • Siga para o final', cardX + cardW - padX, footerCenterY + 1);

  ctx.restore();
}

function drawViralWordCaptions(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  aspectRatio: AspectRatio,
  subreddit: string,
  chunkWords: TimedWord[],
  activeWordIndex: number,
  accentColor: string,
  currentTimeSec: number,
): void {
  const isVertical = aspectRatio === '9:16';

  // Selo flutuante discreto no topo
  ctx.save();
  ctx.font = `700 ${isVertical ? 26 : 22}px ${FONT_STACK}`;
  const badgeLabel = subreddit;
  const badgeW = ctx.measureText(badgeLabel).width + 82;
  const badgeH = isVertical ? 56 : 50;
  const badgeX = (width - badgeW) / 2;
  const badgeY = isVertical ? height * 0.08 : height * 0.065;

  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, badgeH / 2);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.stroke();

  drawRedditLogo(ctx, badgeX + badgeH / 2, badgeY + badgeH / 2, badgeH * 0.34);
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeLabel, badgeX + badgeH + 2, badgeY + badgeH / 2 + 1);
  ctx.restore();

  if (chunkWords.length === 0) return;

  const fontSize = isVertical ? 76 : 68;
  const lineHeight = fontSize * 1.24;
  const maxTextW = isVertical ? width * 0.86 : width * 0.74;

  ctx.save();
  ctx.font = `900 ${fontSize}px ${FONT_STACK}`;
  const upperWords = chunkWords.map((w) => w.text.toUpperCase());
  const lines = wrapWordsIntoLines(ctx, upperWords, maxTextW);

  const blockH = lines.length * lineHeight;
  const startY = (height - blockH) / 2 + fontSize * 0.45;
  const spaceW = ctx.measureText(' ').width;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  lines.forEach((line, lineIdx) => {
    let cursorX = (width - line.lineWidth) / 2;
    const centerY = startY + lineIdx * lineHeight;

    line.words.forEach((wordObj) => {
      const sourceWord = chunkWords[wordObj.globalIndex];
      const isActive = sourceWord.index === activeWordIndex;
      const wWidth = ctx.measureText(wordObj.text).width;

      ctx.save();
      const centerX = cursorX + wWidth / 2;
      let popScale = 1;
      if (isActive) {
        const wordElapsed = Math.max(0, currentTimeSec - sourceWord.startSec);
        const wordDur = Math.max(0.12, sourceWord.endSec - sourceWord.startSec);
        const tNorm = Math.min(1, wordElapsed / Math.min(0.16, wordDur));
        popScale = 1 + 0.14 * Math.sin(tNorm * Math.PI * 0.85);
      }

      ctx.translate(centerX, centerY);
      ctx.scale(popScale, popScale);

      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 8;

      ctx.strokeStyle = '#09090B';
      ctx.lineWidth = isVertical ? 16 : 14;
      ctx.strokeText(wordObj.text, -wWidth / 2, 0);

      ctx.fillStyle = isActive ? accentColor : '#FFFFFF';
      ctx.fillText(wordObj.text, -wWidth / 2, 0);

      ctx.restore();
      cursorX += wWidth + spaceW;
    });
  });

  ctx.restore();
}

function drawReadingInCardMode(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  aspectRatio: AspectRatio,
  script: GeneratedStudioScript,
  timedSegments: TimedSegment[],
  activeSegmentIndex: number,
  activeWordIndex: number,
  cardTheme: RedditCardTheme,
  accentColor: string,
): void {
  const isVertical = aspectRatio === '9:16';
  const cardW = isVertical ? width * 0.9 : width * 0.72;
  const cardH = isVertical ? height * 0.68 : height * 0.78;
  const cardX = (width - cardW) / 2;
  const cardY = (height - cardH) / 2;
  const padX = isVertical ? 48 : 56;
  const padY = isVertical ? 40 : 34;

  const isDark = cardTheme === 'dark';
  const cardBg = isDark ? 'rgba(17, 19, 24, 0.95)' : 'rgba(255, 255, 255, 0.97)';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.12)';
  const primaryText = isDark ? '#F8FAFC' : '#0F172A';
  const mutedText = isDark ? '#94A3B8' : '#475569';
  const pillBg = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.06)';

  // Sombra + Fundo do Card
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
  ctx.shadowBlur = 55;
  ctx.shadowOffsetY = 22;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 34);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 34);
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Cabeçalho fixo
  const logoR = isVertical ? 28 : 24;
  const logoX = cardX + padX + logoR;
  const logoY = cardY + padY + logoR;
  drawRedditLogo(ctx, logoX, logoY, logoR);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = primaryText;
  ctx.font = `700 ${isVertical ? 28 : 24}px ${FONT_STACK}`;
  ctx.fillText(script.redditCard.subreddit, logoX + logoR + 18, logoY - 4);

  ctx.fillStyle = mutedText;
  ctx.font = `500 ${isVertical ? 22 : 19}px ${FONT_STACK}`;
  ctx.fillText(script.redditCard.author, logoX + logoR + 18, logoY + 24);

  // Título em destaque
  const titleFontSize = isVertical ? 36 : 30;
  const titleLineH = titleFontSize * 1.24;
  ctx.font = `800 ${titleFontSize}px ${FONT_STACK}`;
  const titleWords = script.redditCard.hookTitle.split(/\s+/).filter(Boolean);
  const titleLines = wrapWordsIntoLines(ctx, titleWords, cardW - padX * 2).slice(0, 3);
  const titleStartY = logoY + logoR + 48;
  ctx.fillStyle = primaryText;
  titleLines.forEach((line, idx) => {
    ctx.fillText(line.words.map((w) => w.text).join(' '), cardX + padX, titleStartY + idx * titleLineH);
  });

  // Divisor superior
  const contentTopY = titleStartY + titleLines.length * titleLineH + 14;
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX + padX, contentTopY);
  ctx.lineTo(cardX + cardW - padX, contentTopY);
  ctx.stroke();

  // Área de leitura com clipping e auto-scroll
  const footerH = isVertical ? 82 : 70;
  const bodyTop = contentTopY + 24;
  const bodyBottom = cardY + cardH - footerH - 12;
  const bodyHeight = Math.max(120, bodyBottom - bodyTop);
  const bodyMaxW = cardW - padX * 2;
  const bodyFontSize = isVertical ? 38 : 30;
  const bodyLineH = bodyFontSize * 1.38;
  const paragraphGap = bodyFontSize * 0.85;

  ctx.font = `600 ${bodyFontSize}px ${FONT_STACK}`;
  const spaceW = ctx.measureText(' ').width;

  interface LayoutParagraph {
    segIndex: number;
    lines: Array<{ words: Array<{ text: string; globalIndex: number }>; lineWidth: number }>;
    yStart: number;
    yEnd: number;
  }

  const paragraphs: LayoutParagraph[] = [];
  let cursorY = 0;

  timedSegments.forEach((seg, segIdx) => {
    const wordsText = seg.words.map((w) => w.text);
    const lines = wrapWordsIntoLines(ctx, wordsText, bodyMaxW);
    const yStart = cursorY;
    const yEnd = yStart + lines.length * bodyLineH;
    paragraphs.push({ segIndex: segIdx, lines, yStart, yEnd });
    cursorY = yEnd + paragraphGap;
  });

  // Calcula foco de scroll para manter a palavra ativa visível confortavelmente
  let targetFocusY = 0;
  const activeParagraph = paragraphs.find((p) => p.segIndex === activeSegmentIndex);
  if (activeParagraph) {
    let activeLineIdx = 0;
    if (activeWordIndex >= 0) {
      const foundLine = activeParagraph.lines.findIndex((line) =>
        line.words.some((w) => w.globalIndex === activeWordIndex),
      );
      if (foundLine >= 0) activeLineIdx = foundLine;
    }
    targetFocusY = activeParagraph.yStart + activeLineIdx * bodyLineH;
  }

  const totalTextHeight = Math.max(0, cursorY - paragraphGap);
  const maxScroll = Math.max(0, totalTextHeight - bodyHeight);
  const desiredScroll = Math.max(0, Math.min(maxScroll, targetFocusY - bodyHeight * 0.42));

  ctx.save();
  ctx.beginPath();
  ctx.rect(cardX + 12, bodyTop, cardW - 24, bodyHeight);
  ctx.clip();

  paragraphs.forEach((p) => {
    const isPast = p.segIndex < activeSegmentIndex;
    const isActive = p.segIndex === activeSegmentIndex;
    const isFuture = p.segIndex > activeSegmentIndex;

    if (isFuture) return;

    p.lines.forEach((line, lineIdx) => {
      const drawY = bodyTop + p.yStart + lineIdx * bodyLineH + bodyFontSize - desiredScroll;
      if (drawY < bodyTop - bodyLineH || drawY > bodyBottom + bodyLineH) return;

      let cursorX = cardX + padX;
      line.words.forEach((wordObj) => {
        const wWidth = ctx.measureText(wordObj.text).width;

        if (isActive && wordObj.globalIndex === activeWordIndex) {
          ctx.save();
          drawRoundedRect(
            ctx,
            cursorX - 6,
            drawY - bodyFontSize * 0.85,
            wWidth + 12,
            bodyFontSize * 1.12,
            10,
          );
          ctx.fillStyle = accentColor;
          ctx.fill();
          ctx.restore();
          ctx.fillStyle = accentColor.toLowerCase() === '#facc15' ? '#0F172A' : '#FFFFFF';
          ctx.fillText(wordObj.text, cursorX, drawY);
        } else if (isPast) {
          ctx.fillStyle = isDark ? 'rgba(226, 232, 240, 0.46)' : 'rgba(51, 65, 85, 0.46)';
          ctx.fillText(wordObj.text, cursorX, drawY);
        } else if (wordObj.globalIndex < activeWordIndex) {
          ctx.fillStyle = primaryText;
          ctx.fillText(wordObj.text, cursorX, drawY);
        } else {
          ctx.fillStyle = isDark ? 'rgba(248, 250, 252, 0.22)' : 'rgba(15, 23, 42, 0.18)';
          ctx.fillText(wordObj.text, cursorX, drawY);
        }

        cursorX += wWidth + spaceW;
      });
    });
  });

  // Gradiente suave de fade no topo/base do scroll
  const fadeColorStart = isDark ? 'rgba(17, 19, 24, 0.92)' : 'rgba(255, 255, 255, 0.94)';
  const fadeColorEnd = isDark ? 'rgba(17, 19, 24, 0)' : 'rgba(255, 255, 255, 0)';
  if (desiredScroll > 4) {
    const topFade = ctx.createLinearGradient(0, bodyTop, 0, bodyTop + 46);
    topFade.addColorStop(0, fadeColorStart);
    topFade.addColorStop(1, fadeColorEnd);
    ctx.fillStyle = topFade;
    ctx.fillRect(cardX + 12, bodyTop, cardW - 24, 46);
  }
  const botFade = ctx.createLinearGradient(0, bodyBottom - 44, 0, bodyBottom);
  botFade.addColorStop(0, fadeColorEnd);
  botFade.addColorStop(1, fadeColorStart);
  ctx.fillStyle = botFade;
  ctx.fillRect(cardX + 12, bodyBottom - 44, cardW - 24, 44);

  ctx.restore();

  // Divisor & Rodapé fixo
  const footerDividerY = cardY + cardH - footerH;
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX + padX, footerDividerY);
  ctx.lineTo(cardX + cardW - padX, footerDividerY);
  ctx.stroke();

  const footerCenterY = footerDividerY + footerH / 2;
  ctx.font = `700 ${isVertical ? 24 : 21}px ${FONT_STACK}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const upText = `▲ ${script.redditCard.upsLabel}`;
  const upW = ctx.measureText(upText).width + 38;
  drawRoundedRect(ctx, cardX + padX, footerCenterY - 22, upW, 44, 22);
  ctx.fillStyle = pillBg;
  ctx.fill();
  ctx.fillStyle = '#FF4500';
  ctx.fillText(upText, cardX + padX + 19, footerCenterY + 1);

  const cmText = `💬 ${script.redditCard.commentsLabel}`;
  const cmX = cardX + padX + upW + 14;
  const cmW = ctx.measureText(cmText).width + 38;
  drawRoundedRect(ctx, cmX, footerCenterY - 22, cmW, 44, 22);
  ctx.fillStyle = pillBg;
  ctx.fill();
  ctx.fillStyle = mutedText;
  ctx.fillText(cmText, cmX + 19, footerCenterY + 1);

  ctx.textAlign = 'right';
  ctx.fillStyle = mutedText;
  ctx.font = `600 ${isVertical ? 20 : 18}px ${FONT_STACK}`;
  ctx.fillText(
    `${Math.max(1, activeSegmentIndex + 1)} / ${Math.max(1, timedSegments.length)}`,
    cardX + cardW - padX,
    footerCenterY + 1,
  );

  ctx.restore();
}

export function renderRedditVideoFrame(params: CanvasRenderParams): void {
  const {
    ctx,
    width,
    height,
    aspectRatio,
    script,
    timedSegments,
    currentTimeSec,
    visualMode,
    cardTheme,
    accentColor,
    background,
    backgroundVideoEl,
    onCorsFallback,
  } = params;

  ctx.clearRect(0, 0, width, height);

  // Layer 1: Background satisfatório (vídeo local/URL ou procedural)
  let drewVideo = false;
  if (background.type !== 'procedural' && background.videoUrl && backgroundVideoEl) {
    try {
      drewVideo = drawCoverVideo(ctx, backgroundVideoEl, width, height);
    } catch {
      drewVideo = false;
      onCorsFallback?.();
    }
  }

  if (!drewVideo) {
    drawProceduralBackground(ctx, width, height, background.proceduralPreset, currentTimeSec);
  }

  // Layer 2: Escurecimento & Vinheta radial suave
  const clampedDim = Math.max(0.1, Math.min(0.85, background.dimOverlay));
  ctx.fillStyle = `rgba(0, 0, 0, ${clampedDim})`;
  ctx.fillRect(0, 0, width, height);

  const vignette = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.28,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.72,
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.58)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  // Layer 3: Modos de Leitura do Post do Reddit
  const snapshot = getTimelineSnapshot(timedSegments, currentTimeSec, 6);
  const activeSegment = snapshot.activeSegment;

  if (visualMode === 'reading_in_card') {
    drawReadingInCardMode(
      ctx,
      width,
      height,
      aspectRatio,
      script,
      timedSegments,
      snapshot.activeSegmentIndex,
      snapshot.activeWordIndex,
      cardTheme,
      accentColor,
    );
  } else {
    const isHookSegment =
      !activeSegment ||
      activeSegment.phase === 'hook' ||
      snapshot.activeSegmentIndex === 0;

    if (isHookSegment) {
      drawHookRedditCard(
        ctx,
        width,
        height,
        aspectRatio,
        script,
        cardTheme,
        accentColor,
        activeSegment?.words ?? [],
        snapshot.activeWordIndex,
      );
    } else {
      drawViralWordCaptions(
        ctx,
        width,
        height,
        aspectRatio,
        script.redditCard.subreddit,
        snapshot.chunkWords,
        snapshot.activeWordIndex,
        accentColor,
        currentTimeSec,
      );
    }
  }

  // Barra fina de progresso no rodapé do vídeo (retenção visual)
  const barHeight = aspectRatio === '9:16' ? 10 : 8;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(0, height - barHeight, width, barHeight);
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, height - barHeight, width * Math.max(0, Math.min(1, snapshot.progress)), barHeight);
}
