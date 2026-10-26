import { normalizeWorttrefferGuess } from "@/games/worttreffer/engine";
import type { WorttrefferRejectCode, WorttrefferTileMark } from "@/games/worttreffer/types";

import type { WortschmelzeGuess, WortschmelzePuzzle, WortschmelzeState } from "./types";

// Bump when the meaning of a stored metric changes. Raw rows stay readable
// because every payload carries the version it was written with.
export const WORTSCHMELZE_METRICS_VERSION = 1;

export type WortschmelzeSegment = "left" | "overlap" | "right";
export type WortschmelzeHintSource = "earned" | "ad";
export type WortschmelzeRejectCode = WorttrefferRejectCode;

export type WortschmelzeTopology = {
  leftLength: number;
  rightLength: number;
  overlapLength: number;
  answerLength: number;
};

export type WortschmelzeMarkBreakdown = {
  length: number;
  correct: number;
  present: number;
  absent: number;
  /** Share of this segment's tiles in the given mark state, from 0 to 1. */
  correctRate: number;
  presentRate: number;
  absentRate: number;
};

export type WortschmelzeGuessMetrics = {
  metricsVersion: number;
  /** 1-based ordinal of this successful submission within the round. */
  guessNumber: number;
  maxAttempts: number;
  attemptsRemaining: number;
  /** Share of the attempt budget used after this guess, as a percentage. */
  progressPercent: number;
  solved: boolean;
  status: WortschmelzeState["status"];
  revealedLetters: number;
  /** Lengths only; target words are never duplicated into local metrics. */
  topology: WortschmelzeTopology;
  segments: Record<WortschmelzeSegment, WortschmelzeMarkBreakdown>;
};

export type WortschmelzeRejectMetrics = {
  metricsVersion: number;
  rule: WortschmelzeRejectCode;
  normalizedLength: number;
  guessNumber: number;
  maxAttempts: number;
  attemptsRemaining: number;
  progressPercent: number;
  revealedLetters: number;
  topology: WortschmelzeTopology;
};

export type WortschmelzeHintMetrics = {
  metricsVersion: number;
  source: WortschmelzeHintSource;
  revealedLetters: number;
  guessesSoFar: number;
  /** Structural position of the newly revealed letter; the letter itself is not stored. */
  revealedIndex?: number;
  revealedSegment?: WortschmelzeSegment;
  revealedSegmentOffset?: number;
};

type SegmentRange = {
  segment: WortschmelzeSegment;
  start: number;
  end: number;
};

function roundRate(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function roundPercent(value: number): number {
  return Math.round(value * 10) / 10;
}

function rate(count: number, length: number): number {
  return length > 0 ? roundRate(count / length) : 0;
}

export function getWortschmelzeTopology(puzzle: WortschmelzePuzzle): WortschmelzeTopology {
  return {
    leftLength: Array.from(puzzle.left).length,
    rightLength: Array.from(puzzle.right).length,
    overlapLength: Array.from(puzzle.overlap).length,
    answerLength: Array.from(puzzle.answer).length,
  };
}

// The merged answer is left's unique prefix, the shared overlap, then right's
// unique suffix. Using left/right/overlap lengths keeps the segmentation
// correct for any overlap width, not only the curated two-letter case.
function getSegmentRanges(puzzle: WortschmelzePuzzle): SegmentRange[] {
  const { leftLength, rightLength, overlapLength } = getWortschmelzeTopology(puzzle);
  const leftSegmentLength = Math.max(leftLength - overlapLength, 0);
  const rightSegmentLength = Math.max(rightLength - overlapLength, 0);
  const overlapStart = leftSegmentLength;
  const rightStart = overlapStart + overlapLength;

  return [
    { segment: "left", start: 0, end: overlapStart },
    { segment: "overlap", start: overlapStart, end: rightStart },
    { segment: "right", start: rightStart, end: rightStart + rightSegmentLength },
  ];
}

function emptyMarkBreakdown(): WortschmelzeMarkBreakdown {
  return {
    length: 0,
    correct: 0,
    present: 0,
    absent: 0,
    correctRate: 0,
    presentRate: 0,
    absentRate: 0,
  };
}

function getMarkBreakdown(marks: readonly WorttrefferTileMark[]): WortschmelzeMarkBreakdown {
  const counts: Record<WorttrefferTileMark, number> = { correct: 0, present: 0, absent: 0 };

  for (const mark of marks) counts[mark] += 1;

  const length = marks.length;

  return {
    length,
    ...counts,
    correctRate: rate(counts.correct, length),
    presentRate: rate(counts.present, length),
    absentRate: rate(counts.absent, length),
  };
}

function getAttemptProgress(guessNumber: number, maxAttempts: number) {
  return {
    attemptsRemaining: Math.max(maxAttempts - guessNumber, 0),
    progressPercent: maxAttempts > 0 ? roundPercent(Math.min(guessNumber / maxAttempts, 1) * 100) : 0,
  };
}

// Pass the state after the accepted guess so the ordinal and final status are
// read from the same snapshot the player sees.
export function getWortschmelzeGuessMetrics(
  puzzle: WortschmelzePuzzle,
  stateAfter: WortschmelzeState,
  guess: WortschmelzeGuess,
): WortschmelzeGuessMetrics {
  const segments: Record<WortschmelzeSegment, WortschmelzeMarkBreakdown> = {
    left: emptyMarkBreakdown(),
    overlap: emptyMarkBreakdown(),
    right: emptyMarkBreakdown(),
  };

  for (const range of getSegmentRanges(puzzle)) {
    segments[range.segment] = getMarkBreakdown(guess.marks.slice(range.start, range.end));
  }

  const guessNumber = stateAfter.guesses.length;
  const progress = getAttemptProgress(guessNumber, puzzle.maxAttempts);

  return {
    metricsVersion: WORTSCHMELZE_METRICS_VERSION,
    guessNumber,
    maxAttempts: puzzle.maxAttempts,
    ...progress,
    solved: stateAfter.status === "won",
    status: stateAfter.status,
    revealedLetters: stateAfter.revealedIndices?.length ?? 0,
    topology: getWortschmelzeTopology(puzzle),
    segments,
  };
}

export function getWortschmelzeRejectMetrics(
  puzzle: WortschmelzePuzzle,
  state: WortschmelzeState,
  code: WortschmelzeRejectCode,
  rawGuess: string,
): WortschmelzeRejectMetrics {
  const guessNumber = state.guesses.length + 1;

  return {
    metricsVersion: WORTSCHMELZE_METRICS_VERSION,
    rule: code,
    normalizedLength: Array.from(normalizeWorttrefferGuess(rawGuess)).length,
    guessNumber,
    maxAttempts: puzzle.maxAttempts,
    ...getAttemptProgress(guessNumber, puzzle.maxAttempts),
    revealedLetters: state.revealedIndices?.length ?? 0,
    topology: getWortschmelzeTopology(puzzle),
  };
}

function findSegmentAt(puzzle: WortschmelzePuzzle, index: number): { segment: WortschmelzeSegment; offset: number } | null {
  for (const range of getSegmentRanges(puzzle)) {
    if (index >= range.start && index < range.end) {
      return { segment: range.segment, offset: index - range.start };
    }
  }

  return null;
}

// Pass the state after the hint was unlocked so the revealed count includes
// this hint. The newly revealed index is the last entry added by the engine.
export function getWortschmelzeHintMetrics(
  puzzle: WortschmelzePuzzle,
  stateAfter: WortschmelzeState,
  source: WortschmelzeHintSource,
): WortschmelzeHintMetrics {
  const revealedIndices = stateAfter.revealedIndices ?? [];
  const revealedIndex = revealedIndices[revealedIndices.length - 1];
  const location = revealedIndex === undefined ? null : findSegmentAt(puzzle, revealedIndex);

  return {
    metricsVersion: WORTSCHMELZE_METRICS_VERSION,
    source,
    revealedLetters: revealedIndices.length,
    guessesSoFar: stateAfter.guesses.length,
    ...(revealedIndex === undefined ? {} : { revealedIndex }),
    ...(location ? { revealedSegment: location.segment, revealedSegmentOffset: location.offset } : {}),
  };
}
