import type { ScriptPhase, StudioScriptSegment } from '../types/studio.types';

export interface TimedWord {
  text: string;
  index: number;
  startSec: number;
  endSec: number;
}

export interface TimedSegment {
  id: string;
  index: number;
  phase: ScriptPhase;
  displayText: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  words: TimedWord[];
}

export interface TimelineSnapshot {
  activeSegment: TimedSegment | null;
  activeSegmentIndex: number;
  activeWordIndex: number;
  revealedWords: string[];
  chunkWords: TimedWord[];
  chunkStartIndex: number;
  progress: number;
}

function tokenizeWords(text: string): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  return cleaned.split(/\s+/).filter(Boolean);
}

function computePunctuationPauseWeight(word: string): number {
  if (word.includes('...')) return 10;
  const lastChar = word.charAt(word.length - 1);
  if (lastChar === '.' || lastChar === '!' || lastChar === '?') return 6;
  if (lastChar === ',' || lastChar === ';' || lastChar === ':') return 3;
  return 0;
}

function computeWordWeight(word: string): number {
  const baseLength = Math.max(2, word.replace(/[^\p{L}\p{N}]/gu, '').length);
  return baseLength + computePunctuationPauseWeight(word);
}

export function computeFallbackTotalDuration(segments: StudioScriptSegment[]): number {
  const sum = segments.reduce(
    (acc, seg) => acc + (Number.isFinite(seg.estimatedDurationSec) && seg.estimatedDurationSec > 0 ? seg.estimatedDurationSec : 5),
    0,
  );
  return Math.max(4, sum);
}

export function buildTimedTimeline(
  segments: StudioScriptSegment[],
  totalDurationSec: number,
): TimedSegment[] {
  if (segments.length === 0) return [];

  const safeTotalDuration =
    Number.isFinite(totalDurationSec) && totalDurationSec > 0
      ? totalDurationSec
      : computeFallbackTotalDuration(segments);

  const segmentWeights = segments.map((seg) => {
    const words = tokenizeWords(seg.displayText);
    if (words.length === 0) {
      return Math.max(1, seg.estimatedDurationSec || 3);
    }
    const textWeight = words.reduce((acc, w) => acc + computeWordWeight(w), 0);
    return Math.max(1, textWeight);
  });

  const totalWeight = segmentWeights.reduce((acc, w) => acc + w, 0);

  let cursorSec = 0;

  return segments.map((seg, segIndex) => {
    const share = segmentWeights[segIndex] / totalWeight;
    const durationSec =
      segIndex === segments.length - 1
        ? Math.max(0.1, safeTotalDuration - cursorSec)
        : Math.max(0.1, safeTotalDuration * share);

    const startSec = cursorSec;
    const endSec = startSec + durationSec;
    cursorSec = endSec;

    const rawWords = tokenizeWords(seg.displayText);
    const wordWeights = rawWords.map((w) => computeWordWeight(w));
    const totalWordWeight = wordWeights.reduce((acc, w) => acc + w, 0) || 1;

    let wordCursor = startSec;
    const words: TimedWord[] = rawWords.map((word, wIndex) => {
      const wShare = wordWeights[wIndex] / totalWordWeight;
      const wDuration =
        wIndex === rawWords.length - 1
          ? Math.max(0.02, endSec - wordCursor)
          : Math.max(0.02, durationSec * wShare);
      const wStart = wordCursor;
      const wEnd = wStart + wDuration;
      wordCursor = wEnd;

      return {
        text: word,
        index: wIndex,
        startSec: wStart,
        endSec: wEnd,
      };
    });

    return {
      id: seg.id,
      index: segIndex,
      phase: seg.phase,
      displayText: seg.displayText,
      startSec,
      endSec,
      durationSec,
      words,
    };
  });
}

export function getTimelineSnapshot(
  timedSegments: TimedSegment[],
  currentTimeSec: number,
  chunkSize = 6,
): TimelineSnapshot {
  if (timedSegments.length === 0) {
    return {
      activeSegment: null,
      activeSegmentIndex: -1,
      activeWordIndex: -1,
      revealedWords: [],
      chunkWords: [],
      chunkStartIndex: 0,
      progress: 0,
    };
  }

  const totalEnd = timedSegments[timedSegments.length - 1].endSec || 1;
  const clampedTime = Math.max(0, Math.min(currentTimeSec, totalEnd));

  let activeIndex = timedSegments.findIndex(
    (seg) => clampedTime >= seg.startSec && clampedTime < seg.endSec,
  );
  if (activeIndex === -1) {
    activeIndex = clampedTime >= totalEnd ? timedSegments.length - 1 : 0;
  }

  const activeSegment = timedSegments[activeIndex];
  const words = activeSegment.words;

  let activeWordIndex = words.findIndex(
    (w) => clampedTime >= w.startSec && clampedTime < w.endSec,
  );
  if (activeWordIndex === -1 && words.length > 0) {
    activeWordIndex = clampedTime >= activeSegment.endSec ? words.length - 1 : 0;
  }

  const safeChunkSize = Math.max(4, Math.min(7, chunkSize));
  const chunkIndex = activeWordIndex >= 0 ? Math.floor(activeWordIndex / safeChunkSize) : 0;
  const chunkStartIndex = chunkIndex * safeChunkSize;
  const chunkWords = words.slice(chunkStartIndex, chunkStartIndex + safeChunkSize);

  const revealedWords =
    activeWordIndex >= 0 ? words.slice(0, activeWordIndex + 1).map((w) => w.text) : [];

  return {
    activeSegment,
    activeSegmentIndex: activeIndex,
    activeWordIndex,
    revealedWords,
    chunkWords,
    chunkStartIndex,
    progress: totalEnd > 0 ? clampedTime / totalEnd : 0,
  };
}

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatCompactCount(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '0';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(Math.round(value));
}
