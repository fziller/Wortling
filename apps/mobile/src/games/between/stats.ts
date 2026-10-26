import { allowedGuesses } from "./content";
import { getWordPercent, getWordRank } from "./engine";
import type { BetweenState, Guess, GuessRejectCode } from "./types";

// Bump when the meaning of a stored metric changes. Raw rows stay readable
// because every payload carries the version it was written with.
export const BETWEEN_METRICS_VERSION = 1;

const WORD_SCALE = Math.max(allowedGuesses.length - 1, 1);

export type BetweenIntervalSnapshot = {
  /** Words strictly between the open bounds, i.e. still possible candidates. */
  candidateWords: number;
  /** Width of the open interval as a percentage of the whole word list. */
  intervalPercent: number;
};

export type BetweenGuessMetrics = {
  metricsVersion: number;
  /** 1-based ordinal of this submission within the round. */
  guessNumber: number;
  direction: Guess["direction"];
  /** Rank of the guessed word in the whole allowed list, as a percentage. */
  rankPercent: number;
  /** Where the guess landed inside the interval that was open before it. */
  positionInIntervalPercent: number;
  intervalPercentBefore: number;
  intervalPercentAfter: number;
  candidateWordsBefore: number;
  candidateWordsAfter: number;
  eliminatedWords: number;
  /** Share of the pre-guess candidates that left the interval. */
  eliminatedPercent: number;
  revealedLetters: number;
};

export type BetweenRejectMetrics = {
  metricsVersion: number;
  rule: GuessRejectCode;
  letterCount: number;
  guessNumber: number;
  intervalPercent: number;
  candidateWords: number;
  revealedLetters: number;
};

function roundPercent(value: number): number {
  return Math.round(value * 10) / 10;
}

function intervalBetween(lowerBound: string, upperBound: string): BetweenIntervalSnapshot {
  const lowerRank = getWordRank(lowerBound);
  const upperRank = getWordRank(upperBound);

  return {
    candidateWords: Math.max(upperRank - lowerRank - 1, 0),
    intervalPercent: roundPercent(Math.max(0, ((upperRank - lowerRank) / WORD_SCALE) * 100)),
  };
}

export function getBetweenIntervalSnapshot(state: BetweenState): BetweenIntervalSnapshot {
  return intervalBetween(state.lowerBound, state.upperBound);
}

// The next interval follows from the guess alone, so the metric never needs
// the target word: a hit closes the interval, otherwise the guess becomes the
// matching bound.
function intervalAfterGuess(state: BetweenState, guess: Guess): BetweenIntervalSnapshot {
  if (guess.direction === "hit") {
    return { candidateWords: 0, intervalPercent: 0 };
  }

  return guess.direction === "after"
    ? intervalBetween(guess.word, state.upperBound)
    : intervalBetween(state.lowerBound, guess.word);
}

export function getBetweenGuessMetrics(state: BetweenState, guess: Guess): BetweenGuessMetrics {
  const before = intervalBetween(state.lowerBound, state.upperBound);
  const after = intervalAfterGuess(state, guess);
  const lowerRank = getWordRank(state.lowerBound);
  const upperRank = getWordRank(state.upperBound);
  const guessRank = getWordRank(guess.word);
  const eliminatedWords = Math.max(before.candidateWords - after.candidateWords, 0);

  return {
    metricsVersion: BETWEEN_METRICS_VERSION,
    guessNumber: state.guesses.length + 1,
    direction: guess.direction,
    rankPercent: getWordPercent(guess.word),
    positionInIntervalPercent: roundPercent(((guessRank - lowerRank) / Math.max(upperRank - lowerRank, 1)) * 100),
    intervalPercentBefore: before.intervalPercent,
    intervalPercentAfter: after.intervalPercent,
    candidateWordsBefore: before.candidateWords,
    candidateWordsAfter: after.candidateWords,
    eliminatedWords,
    eliminatedPercent: before.candidateWords > 0 ? roundPercent((eliminatedWords / before.candidateWords) * 100) : 0,
    revealedLetters: state.revealedHintIndices?.length ?? 0,
  };
}

export function getBetweenRejectMetrics(
  state: BetweenState,
  code: GuessRejectCode,
  rawGuess: string,
): BetweenRejectMetrics {
  const interval = getBetweenIntervalSnapshot(state);

  return {
    metricsVersion: BETWEEN_METRICS_VERSION,
    rule: code,
    letterCount: Array.from(rawGuess.trim()).length,
    guessNumber: state.guesses.length + 1,
    intervalPercent: interval.intervalPercent,
    candidateWords: interval.candidateWords,
    revealedLetters: state.revealedHintIndices?.length ?? 0,
  };
}
