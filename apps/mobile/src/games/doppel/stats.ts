import { normalizeDoppelGuess } from "./engine";
import type { DoppelHint, DoppelPuzzle, DoppelRejectCode, DoppelState } from "./types";

// Bump when the meaning of a stored metric changes. Raw rows stay readable
// because every payload carries the version it was written with.
export const DOPPEL_METRICS_VERSION = 1;

export type DoppelHintSource = "earned" | "ad";

export type DoppelSolutionMetrics = {
  metricsVersion: number;
  /** 1-based ordinal of this successful submission within the round. */
  guessNumber: number;
  solutionCount: number;
  /** Zero-based index in the puzzle's solution list; 0 is canonical. */
  solutionIndex: number;
  isCanonicalSolution: boolean;
  answerLength: number;
  canonicalAnswerLength: number;
  hintsUnlocked: number;
  hintsAvailable: number;
};

export type DoppelRejectMetrics = {
  metricsVersion: number;
  rule: DoppelRejectCode;
  normalizedLength: number;
  guessNumber: number;
  hintsUnlocked: number;
  hintsAvailable: number;
};

export type DoppelHintMetrics = {
  metricsVersion: number;
  source: DoppelHintSource;
  type: DoppelHint["type"];
  /** 1-based ordinal of the unlocked hint within the puzzle's hint list. */
  ordinal: number;
  hintsUnlocked: number;
  hintsAvailable: number;
  guessesSoFar: number;
  /** Only set for letter hints; the hint's definition text is never stored. */
  letterIndex?: number;
};

export function getDoppelCanonicalAnswerLength(puzzle: DoppelPuzzle): number {
  const canonicalAnswer = puzzle.solutions[0]?.answer;

  return canonicalAnswer ? Array.from(canonicalAnswer).length : 0;
}

export function getDoppelSolutionMetrics(
  puzzle: DoppelPuzzle,
  state: DoppelState,
  solutionIndex: number,
): DoppelSolutionMetrics {
  const answer = puzzle.solutions[solutionIndex]?.answer;

  return {
    metricsVersion: DOPPEL_METRICS_VERSION,
    guessNumber: state.guesses.length + 1,
    solutionCount: puzzle.solutions.length,
    solutionIndex,
    isCanonicalSolution: solutionIndex === 0,
    answerLength: answer ? Array.from(answer).length : 0,
    canonicalAnswerLength: getDoppelCanonicalAnswerLength(puzzle),
    hintsUnlocked: state.unlockedHints,
    hintsAvailable: puzzle.hints?.length ?? 0,
  };
}

export function getDoppelRejectMetrics(
  puzzle: DoppelPuzzle,
  state: DoppelState,
  code: DoppelRejectCode,
  rawGuess: string,
): DoppelRejectMetrics {
  return {
    metricsVersion: DOPPEL_METRICS_VERSION,
    rule: code,
    normalizedLength: Array.from(normalizeDoppelGuess(rawGuess)).length,
    guessNumber: state.guesses.length + 1,
    hintsUnlocked: state.unlockedHints,
    hintsAvailable: puzzle.hints?.length ?? 0,
  };
}

// Pass the state after the hint was unlocked so the ordinal matches the hint
// the player actually saw. Hint values are intentionally omitted; only the
// stable type and an optional letter position are useful for later analysis.
export function getDoppelHintMetrics(
  puzzle: DoppelPuzzle,
  state: DoppelState,
  hint: DoppelHint,
  source: DoppelHintSource,
): DoppelHintMetrics {
  return {
    metricsVersion: DOPPEL_METRICS_VERSION,
    source,
    type: hint.type,
    ordinal: state.unlockedHints,
    hintsUnlocked: state.unlockedHints,
    hintsAvailable: puzzle.hints?.length ?? 0,
    guessesSoFar: state.guesses.length,
    ...(hint.type === "letter" ? { letterIndex: hint.index } : {}),
  };
}
