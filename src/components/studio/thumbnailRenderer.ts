import type {
  AspectRatio,
  RedditCardTheme,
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

const FONT_STACK = '"Inter", "Segoe UI", "Roboto", "Helvetica Neue", Arial, sans-serif';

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

function getContrastTextColor(hex: string): string {
  const { r, g, b } = parseHexColor(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#09090B' : '#FFFFFF';
}

function normalizeToken(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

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

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  targetX: number,
  targetY: number,
  targetW: number,
  targetH: number,
): void {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  if (iw <= 0 || ih <= 0) return;

  const scale = Math.max(targetW / iw, targetH / ih);
  const drawW = iw * scale;
  const drawH = ih * scale;
  const offsetX = targetX + (targetW - drawW) / 2;
  const offsetY = targetY + (targetH - drawH) / 2;

  ctx.save();
  ctx.beginPath();
  ctx.rect(targetX, targetY, targetW, targetH);
  ctx.clip();
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  ctx.restore();
}

function drawCinematicFallbackBackdrop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  accentColor: string,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const baseGrad = ctx.createLinearGradient(x, y, x + w, y + h);
  baseGrad.addColorStop(0, '#09090f');
  baseGrad.addColorStop(0.5, '#131625');
  baseGrad.addColorStop(1, '#07080d');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(x, y, w, h);

  // Glow radial principal na cor de destaque
  const rad1 = ctx.createRadialGradient(
    x + w * 0.25,
    y + h * 0.22,
    0,
    x + w * 0.25,
    y + h * 0.22,
    Math.max(w, h) * 0.68,
  );
  rad1.addColorStop(0, hexToRgba(accentColor, 0.34));
  rad1.addColorStop(0.45, hexToRgba(accentColor, 0.1));
  rad1.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = rad1;
  ctx.fillRect(x, y, w, h);

  // Contra-luz fria sutil para profundidade cinematográfica
  const rad2 = ctx.createRadialGradient(
    x + w * 0.82,
    y + h * 0.78,
    0,
    x + w * 0.82,
    y + h * 0.78,
    Math.max(w, h) * 0.56,
  );
  rad2.addColorStop(0, 'rgba(56, 189, 248, 0.18)');
  rad2.addColorStop(0.5, 'rgba(30, 41, 59, 0.08)');
  rad2.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = rad2;
  ctx.fillRect(x, y, w, h);

  // Grade sutil diagonal de estúdio
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.lineWidth = 2;
  const step = Math.max(48, Math.round(Math.min(w, h) * 0.075));
  for (let gx = x - h; gx < x + w + h; gx += step) {
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx + h * 0.6, y + h);
    ctx.stroke();
  }

  ctx.restore();
}

function drawBackdropLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentColor: string,
  dimOverlay: number,
  showTensionGlow: boolean,
  backdropImage?: HTMLImageElement | null,
): void {
  const hasImage =
    Boolean(backdropImage) &&
    backdropImage !== null &&
    backdropImage !== undefined &&
    backdropImage.complete &&
    backdropImage.naturalWidth > 0;

  if (hasImage && backdropImage) {
    drawCoverImage(ctx, backdropImage, 0, 0, width, height);
  } else {
    drawCinematicFallbackBackdrop(ctx, 0, 0, width, height, accentColor);
  }

  // Escurecimento controlável
  const clampedDim = Math.max(0.08, Math.min(0.88, dimOverlay));
  ctx.fillStyle = `rgba(0, 0, 0, ${clampedDim})`;
  ctx.fillRect(0, 0, width, height);

  // Vinheta radial para destacar o centro
  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    Math.min(width, height) * 0.2,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.78,
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.72)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  // Brilho direcional dramático opcional
  if (showTensionGlow) {
    const topGlow = ctx.createRadialGradient(
      width * 0.5,
      -height * 0.08,
      0,
      width * 0.5,
      -height * 0.08,
      Math.max(width, height) * 0.65,
    );
    topGlow.addColorStop(0, hexToRgba(accentColor, 0.42));
    topGlow.addColorStop(0.55, hexToRgba(accentColor, 0.1));
    topGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, width, height);

    const sideGlow = ctx.createLinearGradient(0, height, width, 0);
    sideGlow.addColorStop(0, hexToRgba(accentColor, 0.22));
    sideGlow.addColorStop(0.35, 'rgba(0,0,0,0)');
    sideGlow.addColorStop(1, hexToRgba(accentColor, 0.14));
    ctx.fillStyle = sideGlow;
    ctx.fillRect(0, 0, width, height);
  }
}

function tokenizeHeadline(headline: string, highlightWord: string): StyledWord[] {
  const rawWords = headline.trim().toUpperCase().split(/\s+/).filter(Boolean);
  if (rawWords.length === 0) return [];

  const targetTokens = highlightWord
    .trim()
    .split(/\s+/)
    .map(normalizeToken)
    .filter(Boolean);

  if (targetTokens.length === 0) {
    return rawWords.map((w) => ({ text: w, isHighlight: false }));
  }

  const normalizedWords = rawWords.map(normalizeToken);
  const highlightFlags = new Array<boolean>(rawWords.length).fill(false);

  // Primeiro tenta match exato da sequência de palavras
  let matchedSequence = false;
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

  // Fallback: match parcial de qualquer token individual
  if (!matchedSequence) {
    const tokenSet = new Set(targetTokens);
    for (let i = 0; i < normalizedWords.length; i += 1) {
      if (tokenSet.has(normalizedWords[i]) && normalizedWords[i].length > 1) {
        highlightFlags[i] = true;
      }
    }
  }

  return rawWords.map((text, idx) => ({
    text,
    isHighlight: highlightFlags[idx],
  }));
}

function layoutHeadline(
  ctx: CanvasRenderingContext2D,
  headline: string,
  highlightWord: string,
  maxWidth: number,
  maxHeight: number,
  initialFontSize: number,
  minFontSize: number,
  maxLines: number,
): { lines: HeadlineLine[]; fontSize: number; lineHeight: number } {
  const words = tokenizeHeadline(headline || 'HISTÓRIA VIRAL', highlightWord);
  let fontSize = initialFontSize;

  while (fontSize >= minFontSize) {
    ctx.font = `900 ${fontSize}px ${FONT_STACK}`;
    const spaceW = ctx.measureText(' ').width * 1.05;
    const lineHeight = fontSize * 1.08;
    const lines: HeadlineLine[] = [];
    let currentLine: StyledWord[] = [];
    let currentWidth = 0;

    for (const word of words) {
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

    const totalH = lines.length * lineHeight;
    const anyOverflow = lines.some((l) => l.width > maxWidth + 4);
    if (lines.length <= maxLines && totalH <= maxHeight && !anyOverflow) {
      return { lines, fontSize, lineHeight };
    }

    fontSize -= 4;
  }

  ctx.font = `900 ${minFontSize}px ${FONT_STACK}`;
  const spaceW = ctx.measureText(' ').width * 1.05;
  const lineHeight = minFontSize * 1.08;
  const fallbackLines: HeadlineLine[] = [];
  let currentLine: StyledWord[] = [];
  let currentWidth = 0;

  for (const word of words) {
    const wordW = ctx.measureText(word.text).width;
    const neededW = currentLine.length === 0 ? wordW : currentWidth + spaceW + wordW;
    if (currentLine.length > 0 && neededW > maxWidth) {
      fallbackLines.push({ words: currentLine, width: currentWidth });
      currentLine = [word];
      currentWidth = wordW;
    } else {
      currentLine.push(word);
      currentWidth = neededW;
    }
  }
  if (currentLine.length > 0) {
    fallbackLines.push({ words: currentLine, width: currentWidth });
  }

  return {
    lines: fallbackLines.slice(0, maxLines),
    fontSize: minFontSize,
    lineHeight,
  };
}

function drawStyledHeadline(
  ctx: CanvasRenderingContext2D,
  lines: HeadlineLine[],
  fontSize: number,
  lineHeight: number,
  anchorX: number,
  topY: number,
  align: 'left' | 'center',
  accentColor: string,
): number {
  ctx.save();
  ctx.font = `900 ${fontSize}px ${FONT_STACK}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  const spaceW = ctx.measureText(' ').width * 1.05;
  const strokeW = Math.max(8, Math.round(fontSize * 0.14));

  lines.forEach((line, lineIdx) => {
    const y = topY + lineIdx * lineHeight;
    let cursorX = align === 'center' ? anchorX - line.width / 2 : anchorX;

    for (const word of line.words) {
      const wordW = ctx.measureText(word.text).width;

      // Sombra pesada para leitura imediata em feeds mobile
      ctx.save();
      ctx.shadowColor = word.isHighlight
        ? hexToRgba(accentColor, 0.72)
        : 'rgba(0, 0, 0, 0.9)';
      ctx.shadowBlur = word.isHighlight ? 34 : 20;
      ctx.shadowOffsetY = 6;
      ctx.lineWidth = strokeW;
      ctx.strokeStyle = 'rgba(5, 5, 9, 0.96)';
      ctx.strokeText(word.text, cursorX, y);
      ctx.restore();

      // Preenchimento principal
      ctx.fillStyle = word.isHighlight ? accentColor : '#FFFFFF';
      ctx.fillText(word.text, cursorX, y);

      cursorX += wordW + spaceW;
    }
  });

  ctx.restore();
  return topY + lines.length * lineHeight;
}

function wrapPlainText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i += 1) {
    const next = current ? `${current} ${words[i]}` : words[i];
    if (current && ctx.measureText(next).width > maxWidth) {
      lines.push(current);
      if (lines.length === maxLines) {
        const last = lines[maxLines - 1];
        lines[maxLines - 1] = last.length > 3 ? `${last.replace(/[.,;:!?-]+$/, '')}...` : last;
        return lines;
      }
      current = words[i];
    } else {
      current = next;
    }
  }

  if (current) {
    lines.push(current);
  }

  if (lines.length > maxLines) {
    const trimmed = lines.slice(0, maxLines);
    const last = trimmed[maxLines - 1];
    trimmed[maxLines - 1] = `${last.replace(/[.,;:!?-]+$/, '')}...`;
    return trimmed;
  }

  return lines;
}

function drawBadgePill(
  ctx: CanvasRenderingContext2D,
  text: string,
  anchorX: number,
  centerY: number,
  align: 'left' | 'center',
  accentColor: string,
  fontSize: number,
  skewDeg = -6,
): number {
  const label = text.trim().toUpperCase();
  if (!label) return centerY;

  ctx.save();
  ctx.font = `900 ${fontSize}px ${FONT_STACK}`;
  const textW = ctx.measureText(label).width;
  const padX = Math.round(fontSize * 0.85);
  const pillW = textW + padX * 2;
  const pillH = Math.round(fontSize * 1.78);
  const pivotX = align === 'center' ? anchorX : anchorX + pillW / 2;

  ctx.translate(pivotX, centerY);
  ctx.transform(1, 0, Math.tan((skewDeg * Math.PI) / 180), 1, 0, 0);

  ctx.shadowColor = hexToRgba(accentColor, 0.55);
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 6;

  drawRoundedRect(ctx, -pillW / 2, -pillH / 2, pillW, pillH, Math.round(pillH * 0.24));
  ctx.fillStyle = accentColor;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.stroke();

  ctx.fillStyle = getContrastTextColor(accentColor);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 2);

  ctx.restore();
  return pillH;
}

function drawGlassRedditPill(
  ctx: CanvasRenderingContext2D,
  subreddit: string,
  upsLabel: string,
  centerX: number,
  centerY: number,
  fontSize: number,
  accentColor: string,
): void {
  const sub = subreddit.startsWith('r/') ? subreddit : `r/${subreddit}`;
  const label = `${sub}  •  ▲ ${upsLabel}`;

  ctx.save();
  ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
  const iconR = fontSize * 0.65;
  const textW = ctx.measureText(label).width;
  const padX = fontSize * 0.8;
  const pillW = padX * 2 + iconR * 2 + fontSize * 0.5 + textW;
  const pillH = fontSize * 2.15;

  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 6;

  drawRoundedRect(ctx, centerX - pillW / 2, centerY - pillH / 2, pillW, pillH, pillH / 2);
  ctx.fillStyle = 'rgba(10, 12, 20, 0.72)';
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.lineWidth = 2;
  ctx.strokeStyle = hexToRgba(accentColor, 0.58);
  ctx.stroke();

  const iconCX = centerX - pillW / 2 + padX + iconR;
  ctx.beginPath();
  ctx.arc(iconCX, centerY, iconR, 0, Math.PI * 2);
  ctx.fillStyle = '#FF4500';
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `900 ${Math.round(fontSize * 0.78)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('r/', iconCX, centerY + 1);

  ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText(label, iconCX + iconR + fontSize * 0.5, centerY + 1);

  ctx.restore();
}

function drawThumbnailRedditCard(
  ctx: CanvasRenderingContext2D,
  cardX: number,
  cardY: number,
  cardW: number,
  cardH: number,
  redditMeta: ThumbnailRedditMeta,
  bodyText: string,
  theme: RedditCardTheme,
  accentColor: string,
  tiltDeg: number,
  isVertical: boolean,
): void {
  const isDark = theme === 'dark';
  const bgColor = isDark ? '#111318' : '#FFFFFF';
  const borderColor = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.14)';
  const primaryText = isDark ? '#F8FAFC' : '#0F172A';
  const mutedText = isDark ? '#94A3B8' : '#475569';
  const pillBg = isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9';

  const padX = isVertical ? 40 : 32;
  const padY = isVertical ? 34 : 26;
  const radius = isVertical ? 36 : 26;

  ctx.save();
  const cx = cardX + cardW / 2;
  const cy = cardY + cardH / 2;
  ctx.translate(cx, cy);
  ctx.rotate((tiltDeg * Math.PI) / 180);
  ctx.translate(-cardW / 2, -cardH / 2);

  // Sombra profunda com leve glow de destaque
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 18;
  drawRoundedRect(ctx, 0, 0, cardW, cardH, radius);
  ctx.fillStyle = bgColor;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.lineWidth = 3;
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  // Faixa superior sutil de acento no topo do card
  ctx.save();
  drawRoundedRect(ctx, 0, 0, cardW, cardH, radius);
  ctx.clip();
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, cardW, isVertical ? 10 : 7);
  ctx.restore();

  // Cabeçalho: avatar circular r/ + subreddit + autor
  const avatarR = isVertical ? 34 : 24;
  const avatarX = padX + avatarR;
  const avatarY = padY + avatarR + 4;

  ctx.beginPath();
  ctx.arc(avatarX, avatarY, avatarR, 0, Math.PI * 2);
  ctx.fillStyle = '#FF4500';
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `900 ${isVertical ? 28 : 20}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('r/', avatarX, avatarY + 1);

  const subText = redditMeta.subreddit.startsWith('r/')
    ? redditMeta.subreddit
    : `r/${redditMeta.subreddit}`;
  const authorText = redditMeta.author.startsWith('u/')
    ? redditMeta.author
    : `u/${redditMeta.author}`;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const metaX = avatarX + avatarR + (isVertical ? 20 : 14);
  ctx.fillStyle = primaryText;
  ctx.font = `800 ${isVertical ? 29 : 21}px ${FONT_STACK}`;
  ctx.fillText(subText, metaX, avatarY - (isVertical ? 26 : 19));

  ctx.fillStyle = mutedText;
  ctx.font = `600 ${isVertical ? 22 : 16}px ${FONT_STACK}`;
  ctx.fillText(`• ${authorText}`, metaX, avatarY + (isVertical ? 6 : 5));

  // Pill "VIRAL" à direita do header
  const tagText = 'VIRAL';
  ctx.font = `800 ${isVertical ? 18 : 13}px ${FONT_STACK}`;
  const tagW = ctx.measureText(tagText).width + 24;
  const tagH = isVertical ? 34 : 26;
  drawRoundedRect(ctx, cardW - padX - tagW, avatarY - tagH / 2, tagW, tagH, tagH / 2);
  ctx.fillStyle = hexToRgba(accentColor, isDark ? 0.22 : 0.14);
  ctx.fill();
  ctx.fillStyle = accentColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tagText, cardW - padX - tagW / 2, avatarY + 1);

  // Corpo (subtext) com auto-fit
  const bodyTop = avatarY + avatarR + (isVertical ? 30 : 20);
  const footerH = isVertical ? 76 : 56;
  const bodyMaxH = cardH - bodyTop - footerH - (isVertical ? 18 : 12);
  const bodyMaxW = cardW - padX * 2;
  let bodyFontSize = isVertical ? 38 : 26;
  let lines: string[] = [];

  while (bodyFontSize >= (isVertical ? 24 : 18)) {
    ctx.font = `800 ${bodyFontSize}px ${FONT_STACK}`;
    const lineH = bodyFontSize * 1.24;
    const maxLines = Math.max(2, Math.floor(bodyMaxH / lineH));
    const candidate = wrapPlainText(ctx, bodyText, bodyMaxW, maxLines);
    if (candidate.length * lineH <= bodyMaxH + 4) {
      lines = candidate;
      break;
    }
    bodyFontSize -= 2;
  }

  if (lines.length === 0) {
    ctx.font = `800 ${isVertical ? 24 : 18}px ${FONT_STACK}`;
    lines = wrapPlainText(ctx, bodyText, bodyMaxW, 3);
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = primaryText;
  const lineH = bodyFontSize * 1.24;
  lines.forEach((line, idx) => {
    ctx.fillText(line, padX, bodyTop + idx * lineH);
  });

  // Divisor & Rodapé com métricas autênticas do Reddit
  const footerY = cardH - footerH;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, footerY);
  ctx.lineTo(cardW - padX, footerY);
  ctx.stroke();

  const fCenterY = footerY + footerH / 2;
  const metricFont = isVertical ? 24 : 17;
  ctx.font = `800 ${metricFont}px ${FONT_STACK}`;
  ctx.textBaseline = 'middle';

  const upLabel = `⬆ ${redditMeta.upsLabel}`;
  const upW = ctx.measureText(upLabel).width + (isVertical ? 40 : 28);
  const pillH = isVertical ? 46 : 34;
  drawRoundedRect(ctx, padX, fCenterY - pillH / 2, upW, pillH, pillH / 2);
  ctx.fillStyle = pillBg;
  ctx.fill();
  ctx.fillStyle = '#FF4500';
  ctx.textAlign = 'center';
  ctx.fillText(upLabel, padX + upW / 2, fCenterY + 1);

  const cmLabel = `💬 ${redditMeta.commentsLabel}`;
  const cmW = ctx.measureText(cmLabel).width + (isVertical ? 40 : 28);
  const cmX = padX + upW + (isVertical ? 16 : 12);
  drawRoundedRect(ctx, cmX, fCenterY - pillH / 2, cmW, pillH, pillH / 2);
  ctx.fillStyle = pillBg;
  ctx.fill();
  ctx.fillStyle = mutedText;
  ctx.fillText(cmLabel, cmX + cmW / 2, fCenterY + 1);

  ctx.restore();
}

function renderRedditSpotlightLayout(params: ThumbnailRenderParams): void {
  const { ctx, width, height, variant, settings, redditMeta, backdropImage } = params;
  const isVertical = settings.aspectRatio === '9:16';
  const accent = settings.accentColor;

  drawBackdropLayer(
    ctx,
    width,
    height,
    accent,
    settings.dimOverlay,
    settings.showTensionGlow,
    backdropImage,
  );

  if (isVertical) {
    // Selo no topo
    const badgeY = 175;
    drawBadgePill(ctx, variant.badgeText, width / 2, badgeY, 'center', accent, 38, -5);

    // Manchete gigante centralizada
    const headlineMaxW = width - 110;
    const headlineMaxH = settings.showRedditCard ? 620 : 980;
    const { lines, fontSize, lineHeight } = layoutHeadline(
      ctx,
      variant.headline,
      variant.highlightWord,
      headlineMaxW,
      headlineMaxH,
      118,
      62,
      4,
    );

    const headlineTopY = settings.showRedditCard ? 290 : 470;
    const afterHeadlineY = drawStyledHeadline(
      ctx,
      lines,
      fontSize,
      lineHeight,
      width / 2,
      headlineTopY,
      'center',
      accent,
    );

    // Card Reddit autêntico inclinado
    if (settings.showRedditCard) {
      const cardW = width - 120;
      const cardH = 440;
      const cardY = Math.max(afterHeadlineY + 64, Math.min(height - cardH - 180, 1140));
      drawThumbnailRedditCard(
        ctx,
        (width - cardW) / 2,
        cardY,
        cardW,
        cardH,
        redditMeta,
        variant.subtext,
        settings.cardTheme,
        accent,
        settings.cardTiltDeg,
        true,
      );
    }

    // Rodapé sutil de branding / retenção
    ctx.fillStyle = accent;
    ctx.fillRect(0, height - 18, width, 18);
  } else {
    // 16:9 horizontal
    const leftPad = 64;
    const badgeY = 92;
    drawBadgePill(
      ctx,
      variant.badgeText,
      settings.showRedditCard ? leftPad : width / 2,
      badgeY,
      settings.showRedditCard ? 'left' : 'center',
      accent,
      26,
      -5,
    );

    const headlineMaxW = settings.showRedditCard ? 640 : width - 160;
    const headlineMaxH = 380;
    const { lines, fontSize, lineHeight } = layoutHeadline(
      ctx,
      variant.headline,
      variant.highlightWord,
      headlineMaxW,
      headlineMaxH,
      92,
      48,
      4,
    );

    drawStyledHeadline(
      ctx,
      lines,
      fontSize,
      lineHeight,
      settings.showRedditCard ? leftPad : width / 2,
      settings.showRedditCard ? 168 : 195,
      settings.showRedditCard ? 'left' : 'center',
      accent,
    );

    if (settings.showRedditCard) {
      const cardW = 500;
      const cardH = 320;
      const cardX = width - cardW - 56;
      const cardY = (height - cardH) / 2 + 12;
      drawThumbnailRedditCard(
        ctx,
        cardX,
        cardY,
        cardW,
        cardH,
        redditMeta,
        variant.subtext,
        settings.cardTheme,
        accent,
        settings.cardTiltDeg,
        false,
      );
    } else {
      ctx.save();
      ctx.font = `700 28px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
      const subLines = wrapPlainText(ctx, variant.subtext, width - 220, 2);
      subLines.forEach((line, idx) => {
        ctx.fillText(line, width / 2, 540 + idx * 38);
      });
      ctx.restore();
    }

    ctx.fillStyle = accent;
    ctx.fillRect(0, height - 10, width, 10);
  }
}

function renderSplitDramaLayout(params: ThumbnailRenderParams): void {
  const { ctx, width, height, variant, settings, redditMeta, backdropImage } = params;
  const isVertical = settings.aspectRatio === '9:16';
  const accent = settings.accentColor;
  const hasImage =
    Boolean(backdropImage) &&
    backdropImage !== null &&
    backdropImage !== undefined &&
    backdropImage.complete &&
    backdropImage.naturalWidth > 0;

  if (isVertical) {
    const splitY = Math.round(height * 0.44);

    // Painel superior: arte cinematográfica em destaque
    if (hasImage && backdropImage) {
      drawCoverImage(ctx, backdropImage, 0, 0, width, splitY);
    } else {
      drawCinematicFallbackBackdrop(ctx, 0, 0, width, splitY, accent);
    }
    ctx.fillStyle = `rgba(0, 0, 0, ${Math.max(0.05, settings.dimOverlay * 0.45)})`;
    ctx.fillRect(0, 0, width, splitY);

    // Pílula glass do Reddit na arte superior
    drawGlassRedditPill(ctx, redditMeta.subreddit, redditMeta.upsLabel, width / 2, 118, 28, accent);

    // Painel inferior: superfície editorial escura
    const panelGrad = ctx.createLinearGradient(0, splitY - 40, 0, height);
    panelGrad.addColorStop(0, '#0f1219');
    panelGrad.addColorStop(0.55, '#090b10');
    panelGrad.addColorStop(1, '#040507');
    ctx.fillStyle = panelGrad;
    ctx.fillRect(0, splitY, width, height - splitY);

    // Barra diagonal de tensão separando arte e editorial
    ctx.save();
    ctx.fillStyle = accent;
    ctx.shadowColor = hexToRgba(accent, 0.75);
    ctx.shadowBlur = 28;
    ctx.beginPath();
    ctx.moveTo(0, splitY - 22);
    ctx.lineTo(width, splitY + 18);
    ctx.lineTo(width, splitY + 38);
    ctx.lineTo(0, splitY - 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Selo sobreposto na linha divisória
    drawBadgePill(ctx, variant.badgeText, width / 2, splitY + 16, 'center', accent, 34, -4);

    // Manchete explosiva
    const { lines, fontSize, lineHeight } = layoutHeadline(
      ctx,
      variant.headline,
      variant.highlightWord,
      width - 104,
      settings.showRedditCard ? 410 : 680,
      106,
      58,
      3,
    );
    const afterHeadlineY = drawStyledHeadline(
      ctx,
      lines,
      fontSize,
      lineHeight,
      width / 2,
      splitY + 96,
      'center',
      accent,
    );

    if (settings.showRedditCard) {
      const cardW = width - 110;
      const cardH = 380;
      const cardY = Math.max(afterHeadlineY + 34, height - cardH - 96);
      drawThumbnailRedditCard(
        ctx,
        (width - cardW) / 2,
        cardY,
        cardW,
        cardH,
        redditMeta,
        variant.subtext,
        settings.cardTheme,
        accent,
        settings.cardTiltDeg * 0.7,
        true,
      );
    } else {
      ctx.save();
      ctx.font = `700 38px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.94)';
      const subLines = wrapPlainText(ctx, variant.subtext, width - 140, 4);
      subLines.forEach((line, idx) => {
        ctx.fillText(line, width / 2, afterHeadlineY + 48 + idx * 52);
      });
      ctx.restore();
    }
  } else {
    // 16:9 horizontal dividido esquerda (editorial) / direita (arte)
    const splitX = Math.round(width * 0.57);

    // Arte à direita
    if (hasImage && backdropImage) {
      drawCoverImage(ctx, backdropImage, splitX - 30, 0, width - splitX + 30, height);
    } else {
      drawCinematicFallbackBackdrop(ctx, splitX - 30, 0, width - splitX + 30, height, accent);
    }
    ctx.fillStyle = `rgba(0, 0, 0, ${Math.max(0.05, settings.dimOverlay * 0.45)})`;
    ctx.fillRect(splitX - 30, 0, width - splitX + 30, height);

    // Polígono editorial escuro à esquerda
    ctx.save();
    const leftGrad = ctx.createLinearGradient(0, 0, splitX + 40, height);
    leftGrad.addColorStop(0, '#07080d');
    leftGrad.addColorStop(0.6, '#101420');
    leftGrad.addColorStop(1, '#090b10');
    ctx.fillStyle = leftGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(splitX + 38, 0);
    ctx.lineTo(splitX - 28, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Barra diagonal de tensão
    ctx.save();
    ctx.fillStyle = accent;
    ctx.shadowColor = hexToRgba(accent, 0.72);
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.moveTo(splitX + 26, 0);
    ctx.lineTo(splitX + 44, 0);
    ctx.lineTo(splitX - 22, height);
    ctx.lineTo(splitX - 40, height);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (settings.showTensionGlow) {
      const edgeGlow = ctx.createRadialGradient(
        splitX,
        height * 0.5,
        0,
        splitX,
        height * 0.5,
        360,
      );
      edgeGlow.addColorStop(0, hexToRgba(accent, 0.28));
      edgeGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = edgeGlow;
      ctx.fillRect(0, 0, width, height);
    }

    // Conteúdo editorial à esquerda
    const padL = 56;
    drawBadgePill(ctx, variant.badgeText, padL, 76, 'left', accent, 24, -6);

    const { lines, fontSize, lineHeight } = layoutHeadline(
      ctx,
      variant.headline,
      variant.highlightWord,
      splitX - 110,
      settings.showRedditCard ? 290 : 420,
      82,
      46,
      3,
    );
    const afterHeadlineY = drawStyledHeadline(
      ctx,
      lines,
      fontSize,
      lineHeight,
      padL,
      138,
      'left',
      accent,
    );

    if (settings.showRedditCard) {
      const cardW = splitX - 110;
      const cardH = 225;
      const cardY = Math.max(afterHeadlineY + 22, height - cardH - 42);
      drawThumbnailRedditCard(
        ctx,
        padL,
        cardY,
        cardW,
        cardH,
        redditMeta,
        variant.subtext,
        settings.cardTheme,
        accent,
        settings.cardTiltDeg * 0.45,
        false,
      );
    } else {
      ctx.save();
      ctx.font = `700 24px ${FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.92)';
      const subLines = wrapPlainText(ctx, variant.subtext, splitX - 120, 3);
      subLines.forEach((line, idx) => {
        ctx.fillText(line, padL, afterHeadlineY + 28 + idx * 34);
      });
      ctx.restore();
    }

    // Pílula glass do Reddit na arte direita
    drawGlassRedditPill(
      ctx,
      redditMeta.subreddit,
      redditMeta.upsLabel,
      splitX + (width - splitX) / 2 + 12,
      74,
      20,
      accent,
    );
  }
}

function renderViralShockLayout(params: ThumbnailRenderParams): void {
  const { ctx, width, height, variant, settings, redditMeta, backdropImage } = params;
  const isVertical = settings.aspectRatio === '9:16';
  const accent = settings.accentColor;

  drawBackdropLayer(
    ctx,
    width,
    height,
    accent,
    Math.max(0.12, settings.dimOverlay * 0.85),
    settings.showTensionGlow,
    backdropImage,
  );

  // Moldura cinematográfica sutil em torno da imagem
  ctx.save();
  ctx.strokeStyle = hexToRgba(accent, 0.35);
  ctx.lineWidth = isVertical ? 14 : 10;
  ctx.strokeRect(
    isVertical ? 18 : 14,
    isVertical ? 18 : 14,
    width - (isVertical ? 36 : 28),
    height - (isVertical ? 36 : 28),
  );
  ctx.restore();

  if (isVertical) {
    // Pílula glass no topo
    drawGlassRedditPill(ctx, redditMeta.subreddit, redditMeta.upsLabel, width / 2, 132, 30, accent);

    // Selo viral inclinado
    drawBadgePill(ctx, variant.badgeText, width / 2, 920, 'center', accent, 42, -8);

    // Manchete ultra impactante sobre a faixa inferior
    const bottomGrad = ctx.createLinearGradient(0, height * 0.45, 0, height);
    bottomGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    bottomGrad.addColorStop(0.35, 'rgba(0, 0, 0, 0.58)');
    bottomGrad.addColorStop(1, 'rgba(0, 0, 0, 0.94)');
    ctx.fillStyle = bottomGrad;
    ctx.fillRect(0, height * 0.45, width, height * 0.55);

    const { lines, fontSize, lineHeight } = layoutHeadline(
      ctx,
      variant.headline,
      variant.highlightWord,
      width - 104,
      580,
      128,
      64,
      4,
    );
    const afterHeadlineY = drawStyledHeadline(
      ctx,
      lines,
      fontSize,
      lineHeight,
      width / 2,
      1000,
      'center',
      accent,
    );

    // Faixa inferior limpa para subtext
    const stripY = Math.max(afterHeadlineY + 42, height - 290);
    const stripW = width - 120;
    const stripH = 190;
    const stripX = (width - stripW) / 2;

    ctx.save();
    drawRoundedRect(ctx, stripX, stripY, stripW, stripH, 28);
    ctx.fillStyle = 'rgba(10, 12, 18, 0.84)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.stroke();

    // Marcador lateral de acento
    drawRoundedRect(ctx, stripX + 18, stripY + 28, 10, stripH - 56, 5);
    ctx.fillStyle = accent;
    ctx.fill();

    ctx.font = `700 32px ${FONT_STACK}`;
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const subLines = wrapPlainText(ctx, variant.subtext, stripW - 92, 3);
    const subLineH = 42;
    const startY = stripY + stripH / 2 - ((subLines.length - 1) * subLineH) / 2;
    subLines.forEach((line, idx) => {
      ctx.fillText(line, stripX + 52, startY + idx * subLineH);
    });
    ctx.restore();
  } else {
    // 16:9 horizontal foco máximo na arte
    drawGlassRedditPill(ctx, redditMeta.subreddit, redditMeta.upsLabel, width / 2, 76, 22, accent);

    const bottomGrad = ctx.createLinearGradient(0, height * 0.25, 0, height);
    bottomGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    bottomGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0.56)');
    bottomGrad.addColorStop(1, 'rgba(0, 0, 0, 0.92)');
    ctx.fillStyle = bottomGrad;
    ctx.fillRect(0, height * 0.25, width, height * 0.75);

    drawBadgePill(ctx, variant.badgeText, width / 2, 232, 'center', accent, 30, -7);

    const { lines, fontSize, lineHeight } = layoutHeadline(
      ctx,
      variant.headline,
      variant.highlightWord,
      width - 140,
      260,
      104,
      54,
      2,
    );
    drawStyledHeadline(ctx, lines, fontSize, lineHeight, width / 2, 290, 'center', accent);

    // Faixa inferior limpa para subtext
    const stripW = width - 160;
    const stripH = 104;
    const stripX = (width - stripW) / 2;
    const stripY = height - stripH - 38;

    ctx.save();
    drawRoundedRect(ctx, stripX, stripY, stripW, stripH, 20);
    ctx.fillStyle = 'rgba(10, 12, 18, 0.84)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.stroke();

    drawRoundedRect(ctx, stripX + 16, stripY + 20, 8, stripH - 40, 4);
    ctx.fillStyle = accent;
    ctx.fill();

    ctx.font = `700 24px ${FONT_STACK}`;
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const subLines = wrapPlainText(ctx, variant.subtext, stripW - 76, 2);
    const subLineH = 32;
    const startY = stripY + stripH / 2 - ((subLines.length - 1) * subLineH) / 2;
    subLines.forEach((line, idx) => {
      ctx.fillText(line, stripX + 44, startY + idx * subLineH);
    });
    ctx.restore();
  }
}

export function renderThumbnailFrame(params: ThumbnailRenderParams): void {
  const { ctx, width, height, variant } = params;
  ctx.clearRect(0, 0, width, height);

  switch (variant.layoutPreset) {
    case 'split_drama':
      renderSplitDramaLayout(params);
      break;
    case 'viral_shock':
      renderViralShockLayout(params);
      break;
    case 'reddit_spotlight':
    default:
      renderRedditSpotlightLayout(params);
      break;
  }
}
