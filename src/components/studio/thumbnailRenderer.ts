import type {
  AspectRatio,
  ThumbnailConceptVariant,
  ThumbnailVisualSettings,
} from '../../types/studio.types';

export interface ThumbnailRedditMeta {
  subreddit: string;
  author: string;
  upsLabel: string;
  commentsLabel: string;
}

export interface ThumbnailRenderParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  variant: ThumbnailConceptVariant;
  settings: ThumbnailVisualSettings;
  redditMeta: ThumbnailRedditMeta;
  backdropImage?: HTMLImageElement | null;
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

interface StyledWord {
  text: string;
  isHighlight: boolean;
}

interface HeadlineLine {
  words: StyledWord[];
  width: number;
}

interface HeadlineLayoutResult {
  lines: HeadlineLine[];
  fontSize: number;
  lineHeight: number;
  totalHeight: number;
}

interface PillDimensions {
  width: number;
  height: number;
}

type HeadlineSurface = 'dark' | 'light' | 'floating';

const FONT_STACK =
  '"Inter", "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif';

export function getThumbnailDimensions(aspectRatio: AspectRatio): {
  width: number;
  height: number;
} {
  return aspectRatio === '9:16'
    ? { width: 1080, height: 1920 }
    : { width: 1280, height: 720 };
}

function parseHexColor(hex: string): RgbColor {
  const clean = hex.trim().replace('#', '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return { r, g, b };
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return { r, g, b };
  }
  return { r: 255, g: 69, b: 0 };
}

function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = parseHexColor(hex);
  const clamped = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${clamped})`;
}

function getRelativeLuminance(hex: string): number {
  const { r, g, b } = parseHexColor(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function getContrastTextColor(hex: string): string {
  return getRelativeLuminance(hex) > 0.6 ? '#09090B' : '#FFFFFF';
}

function normalizeToken(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function formatSubreddit(raw: string): string {
  const clean = raw.trim() || 'r/stories';
  return clean.startsWith('r/') ? clean : `r/${clean}`;
}

function formatAuthor(raw: string): string {
  const clean = raw.trim() || 'u/anonimo';
  return clean.startsWith('u/') ? clean : `u/${clean}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateTextToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (maxWidth <= 0) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;

  const ellipsis = '...';
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}${ellipsis}`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed.trimEnd()}${ellipsis}`;
}

function drawMinimalFallbackBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentColor: string,
): void {
  const baseGrad = ctx.createLinearGradient(0, 0, width, height);
  baseGrad.addColorStop(0, '#0c0e14');
  baseGrad.addColorStop(0.55, '#11151f');
  baseGrad.addColorStop(1, '#141822');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  // Bokeh difuso sutil — zero linhas, zero grades
  const bokehWarm = ctx.createRadialGradient(
    width * 0.28,
    height * 0.3,
    0,
    width * 0.28,
    height * 0.3,
    Math.max(width, height) * 0.5,
  );
  bokehWarm.addColorStop(0, hexToRgba(accentColor, 0.08));
  bokehWarm.addColorStop(0.6, hexToRgba(accentColor, 0.025));
  bokehWarm.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bokehWarm;
  ctx.fillRect(0, 0, width, height);

  const bokehCool = ctx.createRadialGradient(
    width * 0.76,
    height * 0.72,
    0,
    width * 0.76,
    height * 0.72,
    Math.max(width, height) * 0.46,
  );
  bokehCool.addColorStop(0, 'rgba(148, 163, 184, 0.06)');
  bokehCool.addColorStop(0.6, 'rgba(148, 163, 184, 0.02)');
  bokehCool.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bokehCool;
  ctx.fillRect(0, 0, width, height);
}

function drawMinimalBlurredBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  settings: ThumbnailVisualSettings,
  backdropImage?: HTMLImageElement | null,
): void {
  // Base opaca para evitar qualquer transparência nas bordas durante o blur
  ctx.fillStyle = '#0c0e14';
  ctx.fillRect(0, 0, width, height);

  const hasImage =
    Boolean(backdropImage) &&
    backdropImage !== null &&
    backdropImage !== undefined &&
    backdropImage.complete &&
    backdropImage.naturalWidth > 0 &&
    backdropImage.naturalHeight > 0;

  if (hasImage && backdropImage) {
    const blurPx = Math.max(0, Math.min(32, settings.blurPx));
    // Overscan de 1.08x (com margem extra se blurPx for alto) para eliminar bordas escuras/vazias nos cantos
    const overW = Math.max(width * 1.08, width + blurPx * 2.5);
    const overH = Math.max(height * 1.08, height + blurPx * 2.5);
    const iw = backdropImage.naturalWidth;
    const ih = backdropImage.naturalHeight;
    const scale = Math.max(overW / iw, overH / ih);
    const drawW = iw * scale;
    const drawH = ih * scale;
    const offsetX = (width - drawW) / 2;
    const offsetY = (height - drawH) / 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.clip();
    if (blurPx > 0) {
      ctx.filter = `blur(${blurPx}px)`;
    }
    ctx.drawImage(backdropImage, offsetX, offsetY, drawW, drawH);
    ctx.restore();
  } else {
    drawMinimalFallbackBackdrop(ctx, width, height, settings.accentColor);
  }

  // Véu fosco uniforme controlável
  const clampedDim = Math.max(0.1, Math.min(0.8, settings.dimOverlay));
  ctx.fillStyle = `rgba(0, 0, 0, ${clampedDim})`;
  ctx.fillRect(0, 0, width, height);

  // Vinheta suave e discreta nas bordas
  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.28,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.78,
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.36)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}

function tokenizeNaturalHeadline(headline: string, highlightWord: string): StyledWord[] {
  // Preserva maiúsculas e minúsculas naturais (sentence case)
  const cleanHeadline = headline.trim() || 'História do Reddit';
  const rawWords = cleanHeadline.split(/\s+/).filter(Boolean);
  if (rawWords.length === 0) return [];

  const targetTokens = highlightWord
    .trim()
    .split(/\s+/)
    .map(normalizeToken)
    .filter(Boolean);

  if (targetTokens.length === 0) {
    return rawWords.map((text) => ({ text, isHighlight: false }));
  }

  const normalizedWords = rawWords.map(normalizeToken);
  const highlightFlags = new Array<boolean>(rawWords.length).fill(false);

  // 1. Match exato de sequência contígua
  let matchedSequence = false;
  if (targetTokens.length <= normalizedWords.length) {
    for (let i = 0; i <= normalizedWords.length - targetTokens.length; i += 1) {
      let allMatch = true;
      for (let j = 0; j < targetTokens.length; j += 1) {
        if (normalizedWords[i + j] !== targetTokens[j]) {
          allMatch = false;
          break;
        }
      }
      if (allMatch) {
        for (let j = 0; j < targetTokens.length; j += 1) {
          highlightFlags[i + j] = true;
        }
        matchedSequence = true;
        break;
      }
    }
  }

  // 2. Fallback: tokens individuais relevantes
  if (!matchedSequence) {
    const tokenSet = new Set(targetTokens);
    for (let i = 0; i < normalizedWords.length; i += 1) {
      if (tokenSet.has(normalizedWords[i]) && normalizedWords[i].length >= 2) {
        highlightFlags[i] = true;
      }
    }
  }

  return rawWords.map((text, idx) => ({
    text,
    isHighlight: highlightFlags[idx],
  }));
}

function splitOversizedTokens(
  ctx: CanvasRenderingContext2D,
  words: StyledWord[],
  maxWidth: number,
): StyledWord[] {
  const safeWords: StyledWord[] = [];

  for (const word of words) {
    if (ctx.measureText(word.text).width <= maxWidth) {
      safeWords.push(word);
      continue;
    }

    let chunk = '';
    for (const ch of word.text) {
      const candidate = `${chunk}${ch}`;
      if (chunk.length > 0 && ctx.measureText(candidate).width > maxWidth) {
        safeWords.push({ text: chunk, isHighlight: word.isHighlight });
        chunk = ch;
      } else {
        chunk = candidate;
      }
    }
    if (chunk.length > 0) {
      safeWords.push({ text: chunk, isHighlight: word.isHighlight });
    }
  }

  return safeWords;
}

function buildWrappedLines(
  ctx: CanvasRenderingContext2D,
  words: StyledWord[],
  maxWidth: number,
): HeadlineLine[] {
  const safeWords = splitOversizedTokens(ctx, words, maxWidth);
  const spaceW = ctx.measureText(' ').width;
  const lines: HeadlineLine[] = [];
  let currentLine: StyledWord[] = [];
  let currentWidth = 0;

  for (const word of safeWords) {
    const wordW = ctx.measureText(word.text).width;
    const neededW = currentLine.length === 0 ? wordW : currentWidth + spaceW + wordW;

    if (currentLine.length > 0 && neededW > maxWidth) {
      lines.push({ words: currentLine, width: currentWidth });
      currentLine = [word];
      currentWidth = wordW;
    } else {
      currentLine.push(word);
      currentWidth = neededW;
    }
  }

  if (currentLine.length > 0) {
    lines.push({ words: currentLine, width: currentWidth });
  }

  return lines;
}

function pickInitialHeadlineFontSize(
  charCount: number,
  isVertical: boolean,
  isFloating: boolean,
): number {
  if (isFloating) {
    if (isVertical) {
      if (charCount <= 65) return 66;
      if (charCount <= 105) return 58;
      return 50;
    }
    if (charCount <= 65) return 58;
    if (charCount <= 105) return 50;
    return 44;
  }

  if (isVertical) {
    if (charCount <= 65) return 58;
    if (charCount <= 105) return 52;
    return 46;
  }
  if (charCount <= 65) return 50;
  if (charCount <= 105) return 45;
  return 40;
}

function layoutMinimalHeadline(
  ctx: CanvasRenderingContext2D,
  headline: string,
  highlightWord: string,
  maxWidth: number,
  maxHeight: number,
  isVertical: boolean,
  isFloating: boolean,
  fontWeight: 700 | 800,
): HeadlineLayoutResult {
  const cleanText = headline.trim() || 'História do Reddit';
  const words = tokenizeNaturalHeadline(cleanText, highlightWord);
  const initialSize = pickInitialHeadlineFontSize(cleanText.length, isVertical, isFloating);
  const minFontSize = isVertical ? 34 : 28;
  const maxLines = isVertical ? 6 : 5;

  let fontSize = initialSize;
  while (fontSize >= minFontSize) {
    ctx.font = `${fontWeight} ${fontSize}px ${FONT_STACK}`;
    const lineHeight = Math.round(fontSize * 1.32);
    const lines = buildWrappedLines(ctx, words, maxWidth);
    const totalHeight = lines.length * lineHeight;

    if (lines.length <= maxLines && totalHeight <= maxHeight) {
      return {
        lines,
        fontSize,
        lineHeight,
        totalHeight,
      };
    }

    fontSize -= 2;
  }

  ctx.font = `${fontWeight} ${minFontSize}px ${FONT_STACK}`;
  const fallbackLineHeight = Math.round(minFontSize * 1.32);
  let fallbackLines = buildWrappedLines(ctx, words, maxWidth);

  if (fallbackLines.length > maxLines) {
    fallbackLines = fallbackLines.slice(0, maxLines);
    const lastLine = fallbackLines[maxLines - 1];
    if (lastLine && lastLine.words.length > 0) {
      const lastWordIdx = lastLine.words.length - 1;
      const lastWord = lastLine.words[lastWordIdx];
      const cleaned = lastWord.text.replace(/[.,;:!?-]+$/, '');
      lastLine.words[lastWordIdx] = {
        ...lastWord,
        text: `${cleaned}...`,
      };
      const spaceW = ctx.measureText(' ').width;
      lastLine.width = lastLine.words.reduce(
        (acc, w, idx) => acc + ctx.measureText(w.text).width + (idx > 0 ? spaceW : 0),
        0,
      );
    }
  }

  return {
    lines: fallbackLines,
    fontSize: minFontSize,
    lineHeight: fallbackLineHeight,
    totalHeight: fallbackLines.length * fallbackLineHeight,
  };
}

function drawMinimalHeadline(
  ctx: CanvasRenderingContext2D,
  layout: HeadlineLayoutResult,
  anchorX: number,
  topY: number,
  align: 'left' | 'center',
  primaryColor: string,
  accentColor: string,
  surface: HeadlineSurface,
  fontWeight: 700 | 800,
): number {
  ctx.save();
  ctx.font = `${fontWeight} ${layout.fontSize}px ${FONT_STACK}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  const spaceW = ctx.measureText(' ').width;
  const highLuminanceAccent = getRelativeLuminance(accentColor) > 0.55;

  layout.lines.forEach((line, lineIdx) => {
    const y = topY + lineIdx * layout.lineHeight;
    const startX = align === 'center' ? anchorX - line.width / 2 : anchorX;

    // Pré-calcula posição X e largura de cada palavra da linha
    const wordPositions: Array<{ x: number; width: number; word: StyledWord }> = [];
    let cursorX = startX;
    for (const word of line.words) {
      const w = ctx.measureText(word.text).width;
      wordPositions.push({ x: cursorX, width: w, word });
      cursorX += w + spaceW;
    }

    // Em tema light, desenha grifo suave contínuo atrás de sequências destacadas
    if (surface === 'light') {
      let idx = 0;
      while (idx < wordPositions.length) {
        if (!wordPositions[idx].word.isHighlight) {
          idx += 1;
          continue;
        }
        const spanStart = wordPositions[idx].x;
        let endIdx = idx;
        while (
          endIdx + 1 < wordPositions.length &&
          wordPositions[endIdx + 1].word.isHighlight
        ) {
          endIdx += 1;
        }
        const spanEnd = wordPositions[endIdx].x + wordPositions[endIdx].width;
        const padX = Math.round(layout.fontSize * 0.16);
        const boxY = y - Math.round(layout.fontSize * 0.04);
        const boxH = Math.round(layout.fontSize * 1.16);

        drawRoundedRect(
          ctx,
          spanStart - padX,
          boxY,
          spanEnd - spanStart + padX * 2,
          boxH,
          Math.round(layout.fontSize * 0.2),
        );
        ctx.fillStyle = hexToRgba(accentColor, highLuminanceAccent ? 0.26 : 0.16);
        ctx.fill();

        idx = endIdx + 1;
      }
    }

    // Desenha palavras limpas (zero contorno grosso)
    for (const item of wordPositions) {
      ctx.save();
      if (surface === 'floating') {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 4;
        ctx.fillStyle = item.word.isHighlight ? accentColor : primaryColor;
      } else if (surface === 'light') {
        ctx.fillStyle = item.word.isHighlight
          ? highLuminanceAccent
            ? '#0F172A'
            : accentColor
          : primaryColor;
      } else {
        ctx.fillStyle = item.word.isHighlight ? accentColor : primaryColor;
      }

      ctx.fillText(item.word.text, item.x, y);
      ctx.restore();
    }
  });

  ctx.restore();
  return topY + layout.totalHeight;
}

function measurePartPill(
  ctx: CanvasRenderingContext2D,
  badgeText: string,
  fontSize: number,
): PillDimensions {
  const label = badgeText.trim();
  if (!label) return { width: 0, height: 0 };

  ctx.save();
  ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
  const textW = ctx.measureText(label).width;
  ctx.restore();

  const padX = Math.round(fontSize * 0.76);
  const height = Math.round(fontSize * 1.82);
  const width = Math.round(textW + padX * 2);
  return { width, height };
}

function drawPartPill(
  ctx: CanvasRenderingContext2D,
  badgeText: string,
  leftX: number,
  centerY: number,
  fontSize: number,
  accentColor: string,
): PillDimensions {
  const label = badgeText.trim();
  if (!label) return { width: 0, height: 0 };

  const dims = measurePartPill(ctx, label, fontSize);
  const topY = centerY - dims.height / 2;

  ctx.save();
  drawRoundedRect(ctx, leftX, topY, dims.width, dims.height, dims.height / 2);
  ctx.fillStyle = accentColor;
  ctx.fill();

  ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
  ctx.fillStyle = getContrastTextColor(accentColor);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, leftX + dims.width / 2, centerY + 1);
  ctx.restore();

  return dims;
}

function drawRedditIconCircle(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  radius: number,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#FF4500';
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${Math.round(radius * 0.92)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('r/', centerX, centerY + 1);
  ctx.restore();
}

function drawCardMetricsFooter(
  ctx: CanvasRenderingContext2D,
  leftX: number,
  rightX: number,
  dividerY: number,
  dividerToPillsGap: number,
  pillHeight: number,
  fontSize: number,
  isDark: boolean,
  redditMeta: ThumbnailRedditMeta,
): void {
  ctx.save();

  // Linha divisória sutil
  ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(15, 23, 42, 0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(leftX, dividerY);
  ctx.lineTo(rightX, dividerY);
  ctx.stroke();

  const pillTopY = dividerY + dividerToPillsGap;
  const pillCenterY = pillTopY + pillHeight / 2;
  const pillBg = isDark ? 'rgba(255, 255, 255, 0.055)' : '#F1F5F9';
  const mutedText = isDark ? '#94A3B8' : '#475569';
  const padX = Math.round(fontSize * 0.78);

  ctx.font = `700 ${fontSize}px ${FONT_STACK}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  const upText = `⬆ ${redditMeta.upsLabel}`;
  const upW = Math.round(ctx.measureText(upText).width + padX * 2);
  drawRoundedRect(ctx, leftX, pillTopY, upW, pillHeight, pillHeight / 2);
  ctx.fillStyle = pillBg;
  ctx.fill();
  ctx.fillStyle = isDark ? '#CBD5E1' : '#334155';
  ctx.fillText(upText, leftX + upW / 2, pillCenterY + 1);

  const cmText = `💬 ${redditMeta.commentsLabel}`;
  const cmW = Math.round(ctx.measureText(cmText).width + padX * 2);
  const cmX = leftX + upW + Math.round(fontSize * 0.6);
  drawRoundedRect(ctx, cmX, pillTopY, cmW, pillHeight, pillHeight / 2);
  ctx.fillStyle = pillBg;
  ctx.fill();
  ctx.fillStyle = mutedText;
  ctx.fillText(cmText, cmX + cmW / 2, pillCenterY + 1);

  ctx.restore();
}

/**
 * Layout 1 (`reddit_spotlight`): Card Reddit Minimalista (Padrão)
 * Card centralizado reto (0°), altura dinâmica abraçando o conteúdo, cabeçalho r/subreddit + Parte, título natural e métricas opcionais.
 */
function renderMinimalRedditCardLayout(params: ThumbnailRenderParams): void {
  const { ctx, width, height, variant, settings, redditMeta, backdropImage } = params;
  const isVertical = settings.aspectRatio === '9:16';
  const isDark = settings.cardTheme === 'dark';

  drawMinimalBlurredBackdrop(ctx, width, height, settings, backdropImage);

  const cardW = isVertical ? width - 144 : Math.min(1040, width - 200);
  const padX = isVertical ? 54 : 48;
  const padY = isVertical ? 48 : 38;
  const radius = isVertical ? 36 : 28;
  const innerW = cardW - padX * 2;

  const avatarSize = isVertical ? 54 : 44;
  const partFontSize = isVertical ? 22 : 18;
  const partDims = measurePartPill(ctx, variant.badgeText, partFontSize);
  const headerH = Math.max(avatarSize, partDims.height);
  const headerGap = isVertical ? 32 : 24;

  const dividerGap = isVertical ? 30 : 22;
  const dividerToPills = isVertical ? 20 : 15;
  const metricPillH = isVertical ? 42 : 34;
  const metricFont = isVertical ? 20 : 16;
  const footerTotalH = settings.showMetrics ? dividerGap + dividerToPills + metricPillH : 0;

  const maxCardH = isVertical ? height - 280 : height - 96;
  const maxHeadlineH = Math.max(
    140,
    maxCardH - padY * 2 - headerH - headerGap - footerTotalH,
  );

  const headlineLayout = layoutMinimalHeadline(
    ctx,
    variant.headline,
    variant.highlightWord,
    innerW,
    maxHeadlineH,
    isVertical,
    false,
    700,
  );

  const cardH = padY + headerH + headerGap + headlineLayout.totalHeight + footerTotalH + padY;
  const cardX = Math.round((width - cardW) / 2);
  const cardY = Math.round((height - cardH) / 2);

  const bgColor = isDark ? '#14171F' : '#FFFFFF';
  const borderColor = isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(15, 23, 42, 0.08)';
  const primaryText = isDark ? '#F8FAFC' : '#0F172A';
  const mutedText = isDark ? '#94A3B8' : '#64748B';

  // Superfície do card reto com sombra macia discreta
  ctx.save();
  ctx.shadowColor = isDark ? 'rgba(0, 0, 0, 0.45)' : 'rgba(0, 0, 0, 0.34)';
  ctx.shadowBlur = isVertical ? 44 : 34;
  ctx.shadowOffsetY = isVertical ? 14 : 10;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, radius);
  ctx.fillStyle = bgColor;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = borderColor;
  ctx.stroke();
  ctx.restore();

  // Topo do card: Avatar r/ + r/subreddit • u/autor à esquerda e Pílula da Parte à direita
  const headerCenterY = cardY + padY + headerH / 2;
  const avatarR = avatarSize / 2;
  const avatarCX = cardX + padX + avatarR;
  drawRedditIconCircle(ctx, avatarCX, headerCenterY, avatarR);

  if (partDims.width > 0) {
    drawPartPill(
      ctx,
      variant.badgeText,
      cardX + cardW - padX - partDims.width,
      headerCenterY,
      partFontSize,
      settings.accentColor,
    );
  }

  const metaStartX = avatarCX + avatarR + (isVertical ? 16 : 14);
  const rightReserved = partDims.width > 0 ? partDims.width + (isVertical ? 20 : 16) : 0;
  const availableMetaW = Math.max(120, cardX + cardW - padX - rightReserved - metaStartX);

  const subLabel = formatSubreddit(redditMeta.subreddit);
  const authorLabel = `• ${formatAuthor(redditMeta.author)}`;
  const subFont = isVertical ? 25 : 20;
  const authorFont = isVertical ? 20 : 16;

  ctx.save();
  ctx.font = `700 ${subFont}px ${FONT_STACK}`;
  const subW = ctx.measureText(subLabel).width;
  ctx.font = `500 ${authorFont}px ${FONT_STACK}`;
  const authorGap = isVertical ? 10 : 8;
  const authorW = ctx.measureText(authorLabel).width;

  if (subW + authorGap + authorW <= availableMetaW) {
    // Mesma linha horizontal ultra limpa
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${subFont}px ${FONT_STACK}`;
    ctx.fillStyle = primaryText;
    ctx.fillText(subLabel, metaStartX, headerCenterY + 1);

    ctx.font = `500 ${authorFont}px ${FONT_STACK}`;
    ctx.fillStyle = mutedText;
    ctx.fillText(authorLabel, metaStartX + subW + authorGap, headerCenterY + 1);
  } else {
    // Empilha suavemente quando a pílula da parte for longa (ex.: HISTÓRIA COMPLETA)
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${subFont}px ${FONT_STACK}`;
    ctx.fillStyle = primaryText;
    const safeSub = truncateTextToWidth(ctx, subLabel, availableMetaW);
    const stackedTop = headerCenterY - Math.round((subFont + authorFont + 4) / 2);
    ctx.fillText(safeSub, metaStartX, stackedTop);

    ctx.font = `500 ${authorFont}px ${FONT_STACK}`;
    ctx.fillStyle = mutedText;
    const cleanAuthor = truncateTextToWidth(
      ctx,
      formatAuthor(redditMeta.author),
      availableMetaW,
    );
    ctx.fillText(cleanAuthor, metaStartX, stackedTop + subFont + 4);
  }
  ctx.restore();

  // Título Claro do Vídeo
  const titleTopY = cardY + padY + headerH + headerGap;
  const afterTitleY = drawMinimalHeadline(
    ctx,
    headlineLayout,
    cardX + padX,
    titleTopY,
    'left',
    primaryText,
    settings.accentColor,
    isDark ? 'dark' : 'light',
    700,
  );

  // Rodapé opcional de métricas
  if (settings.showMetrics) {
    drawCardMetricsFooter(
      ctx,
      cardX + padX,
      cardX + cardW - padX,
      afterTitleY + dividerGap,
      dividerToPills,
      metricPillH,
      metricFont,
      isDark,
      redditMeta,
    );
  }
}

/**
 * Layout 2 (`split_drama`): Card Glass Translúcido
 * Painel fosco discreto sobre o fundo em blur, pílula PARTE em destaque ao lado de r/subreddit, título limpo e métricas opcionais.
 */
function renderTranslucentGlassLayout(params: ThumbnailRenderParams): void {
  const { ctx, width, height, variant, settings, redditMeta, backdropImage } = params;
  const isVertical = settings.aspectRatio === '9:16';
  const isDark = settings.cardTheme === 'dark';

  drawMinimalBlurredBackdrop(ctx, width, height, settings, backdropImage);

  const cardW = isVertical ? width - 144 : Math.min(1040, width - 200);
  const padX = isVertical ? 54 : 48;
  const padY = isVertical ? 48 : 38;
  const radius = isVertical ? 36 : 28;
  const innerW = cardW - padX * 2;

  const partFontSize = isVertical ? 22 : 18;
  const partDims = measurePartPill(ctx, variant.badgeText, partFontSize);
  const chipH = isVertical ? 44 : 36;
  const headerH = Math.max(chipH, partDims.height);
  const headerGap = isVertical ? 32 : 24;

  const dividerGap = isVertical ? 28 : 20;
  const dividerToPills = isVertical ? 18 : 14;
  const metricPillH = isVertical ? 40 : 32;
  const metricFont = isVertical ? 19 : 15;
  const footerTotalH = settings.showMetrics ? dividerGap + dividerToPills + metricPillH : 0;

  const maxCardH = isVertical ? height - 280 : height - 96;
  const maxHeadlineH = Math.max(
    140,
    maxCardH - padY * 2 - headerH - headerGap - footerTotalH,
  );

  const headlineLayout = layoutMinimalHeadline(
    ctx,
    variant.headline,
    variant.highlightWord,
    innerW,
    maxHeadlineH,
    isVertical,
    false,
    700,
  );

  const cardH = padY + headerH + headerGap + headlineLayout.totalHeight + footerTotalH + padY;
  const cardX = Math.round((width - cardW) / 2);
  const cardY = Math.round((height - cardH) / 2);

  const glassFill = isDark ? 'rgba(15, 18, 26, 0.72)' : 'rgba(255, 255, 255, 0.86)';
  const glassBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.10)';
  const primaryText = isDark ? '#F8FAFC' : '#0F172A';
  const mutedText = isDark ? '#CBD5E1' : '#475569';

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
  ctx.shadowBlur = isVertical ? 40 : 30;
  ctx.shadowOffsetY = isVertical ? 12 : 8;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, radius);
  ctx.fillStyle = glassFill;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = glassBorder;
  ctx.stroke();
  ctx.restore();

  // Linha superior: Pílula PARTE em destaque à esquerda + r/subreddit ao lado
  const headerCenterY = cardY + padY + headerH / 2;
  let cursorX = cardX + padX;

  if (partDims.width > 0) {
    drawPartPill(
      ctx,
      variant.badgeText,
      cursorX,
      headerCenterY,
      partFontSize,
      settings.accentColor,
    );
    cursorX += partDims.width + (isVertical ? 16 : 14);
  }

  const iconR = isVertical ? 18 : 15;
  drawRedditIconCircle(ctx, cursorX + iconR, headerCenterY, iconR);
  cursorX += iconR * 2 + (isVertical ? 12 : 10);

  const remainingW = Math.max(80, cardX + cardW - padX - cursorX);
  const subFont = isVertical ? 24 : 19;
  const authorFont = isVertical ? 19 : 15;
  const subLabel = formatSubreddit(redditMeta.subreddit);
  const authorLabel = `• ${formatAuthor(redditMeta.author)}`;

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${subFont}px ${FONT_STACK}`;
  const safeSub = truncateTextToWidth(ctx, subLabel, remainingW);
  ctx.fillStyle = primaryText;
  ctx.fillText(safeSub, cursorX, headerCenterY + 1);

  const subMeasuredW = ctx.measureText(safeSub).width;
  const spaceAfterSub = remainingW - subMeasuredW - 10;
  if (spaceAfterSub > 90) {
    ctx.font = `500 ${authorFont}px ${FONT_STACK}`;
    ctx.fillStyle = mutedText;
    const safeAuthor = truncateTextToWidth(ctx, authorLabel, spaceAfterSub);
    ctx.fillText(safeAuthor, cursorX + subMeasuredW + 10, headerCenterY + 1);
  }
  ctx.restore();

  // Título Claro do Vídeo
  const titleTopY = cardY + padY + headerH + headerGap;
  const afterTitleY = drawMinimalHeadline(
    ctx,
    headlineLayout,
    cardX + padX,
    titleTopY,
    'left',
    primaryText,
    settings.accentColor,
    isDark ? 'dark' : 'light',
    700,
  );

  if (settings.showMetrics) {
    drawCardMetricsFooter(
      ctx,
      cardX + padX,
      cardX + cardW - padX,
      afterTitleY + dividerGap,
      dividerToPills,
      metricPillH,
      metricFont,
      isDark,
      redditMeta,
    );
  }
}

/**
 * Layout 3 (`viral_shock`): Título Limpo (Sem Card)
 * Pílula discreta r/subreddit + pílula sólida PARTE lado a lado no topo do bloco central e título branco nítido centralizado sobre o blur.
 */
function renderCleanFloatingTitleLayout(params: ThumbnailRenderParams): void {
  const { ctx, width, height, variant, settings, redditMeta, backdropImage } = params;
  const isVertical = settings.aspectRatio === '9:16';

  drawMinimalBlurredBackdrop(ctx, width, height, settings, backdropImage);

  // Almofada radial suave central para garantir leitura perfeita sobre qualquer vídeo em blur
  const centerCushion = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    0,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.52,
  );
  centerCushion.addColorStop(0, 'rgba(0, 0, 0, 0.24)');
  centerCushion.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = centerCushion;
  ctx.fillRect(0, 0, width, height);

  const maxTextW = isVertical ? width - 160 : Math.min(1040, width - 200);
  const maxHeadlineH = isVertical ? 720 : 380;
  const headlineLayout = layoutMinimalHeadline(
    ctx,
    variant.headline,
    variant.highlightWord,
    maxTextW,
    maxHeadlineH,
    isVertical,
    true,
    800,
  );

  // Mede pílula discreta r/subreddit + pílula sólida PARTE lado a lado
  const pillFont = isVertical ? 23 : 19;
  const partDims = measurePartPill(ctx, variant.badgeText, pillFont);
  const pillH = partDims.height > 0 ? partDims.height : Math.round(pillFont * 1.82);

  const subText = formatSubreddit(redditMeta.subreddit);
  ctx.save();
  ctx.font = `700 ${pillFont}px ${FONT_STACK}`;
  const iconR = Math.round(pillFont * 0.56);
  const subPadX = Math.round(pillFont * 0.72);
  const subTextMaxW = Math.max(140, maxTextW - (partDims.width > 0 ? partDims.width + 16 : 0) - subPadX * 2 - iconR * 2 - 10);
  const safeSubText = truncateTextToWidth(ctx, subText, subTextMaxW);
  const subTextW = ctx.measureText(safeSubText).width;
  ctx.restore();

  const subPillW = Math.round(subPadX * 2 + iconR * 2 + 10 + subTextW);
  const pillsGap = partDims.width > 0 ? (isVertical ? 14 : 12) : 0;
  const totalPillsW = subPillW + pillsGap + partDims.width;

  const pillsToHeadlineGap = isVertical ? 38 : 26;
  const metricFont = isVertical ? 22 : 17;
  const metricsBlockH = settings.showMetrics ? (isVertical ? 32 : 22) + metricFont : 0;
  const totalBlockH = pillH + pillsToHeadlineGap + headlineLayout.totalHeight + metricsBlockH;

  const blockTopY = Math.round((height - totalBlockH) / 2);
  const pillsCenterY = blockTopY + pillH / 2;
  const pillsStartX = Math.round((width - totalPillsW) / 2);

  // 1. Pílula discreta r/subreddit
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 4;
  drawRoundedRect(ctx, pillsStartX, blockTopY, subPillW, pillH, pillH / 2);
  ctx.fillStyle = 'rgba(15, 18, 26, 0.68)';
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.stroke();

  const iconCX = pillsStartX + subPadX + iconR;
  drawRedditIconCircle(ctx, iconCX, pillsCenterY, iconR);

  ctx.font = `700 ${pillFont}px ${FONT_STACK}`;
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(safeSubText, iconCX + iconR + 10, pillsCenterY + 1);
  ctx.restore();

  // 2. Pílula sólida da Parte do Vídeo (se houver)
  if (partDims.width > 0) {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 4;
    drawPartPill(
      ctx,
      variant.badgeText,
      pillsStartX + subPillW + pillsGap,
      pillsCenterY,
      pillFont,
      settings.accentColor,
    );
    ctx.restore();
  }

  // 3. Título do Vídeo centralizado em branco nítido (#F8FAFC) com sombra suave limpa
  const headlineTopY = blockTopY + pillH + pillsToHeadlineGap;
  const afterHeadlineY = drawMinimalHeadline(
    ctx,
    headlineLayout,
    width / 2,
    headlineTopY,
    'center',
    '#F8FAFC',
    settings.accentColor,
    'floating',
    800,
  );

  // 4. Métricas discretas opcionais
  if (settings.showMetrics) {
    ctx.save();
    ctx.font = `600 ${metricFont}px ${FONT_STACK}`;
    ctx.fillStyle = 'rgba(248, 250, 252, 0.78)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 2;
    const metricsY = afterHeadlineY + (isVertical ? 32 : 22);
    ctx.fillText(
      `⬆ ${redditMeta.upsLabel}   •   💬 ${redditMeta.commentsLabel}`,
      width / 2,
      metricsY,
    );
    ctx.restore();
  }
}

export function renderThumbnailFrame(params: ThumbnailRenderParams): void {
  const { ctx, width, height, variant } = params;
  ctx.clearRect(0, 0, width, height);

  switch (variant.layoutPreset) {
    case 'split_drama':
      renderTranslucentGlassLayout(params);
      break;
    case 'viral_shock':
      renderCleanFloatingTitleLayout(params);
      break;
    case 'reddit_spotlight':
    default:
      renderMinimalRedditCardLayout(params);
      break;
  }
}
