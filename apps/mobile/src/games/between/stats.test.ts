import { describe, expect, it } from "vitest";

import { allowedGuesses } from "./content";import { createBetweenState, getWordPercent } from "./engine";
import { BETWEEN_METRICS_VERSION, getBetweenGuessMetrics, getBetweenIntervalSnapshot, getBetweenRejectMetrics } from "./stats";
import type { BetweenState, Guess } from "./types";

function stateWithRange(): BetweenState {
  return {
    targetWord: allowedGuesses[15],
    lowerBound: allowedGuesses[10],
    upperBound: allowedGuesses[20],
    guesses: [],
    status: "playing",
  };
}

function guessAt(index: number, direction: Guess["direction"]): Guess {
  const word = allowedGuesses[index];

  return { word, direction, percent: getWordPercent(word) };
}

describe("between stats metrics", () => {
  it("reports a full interval for a fresh round", () => {
    const snapshot = getBetweenIntervalSnapshot(createBetweenState(allowedGuesses[15]));

    expect(snapshot.intervalPercent).toBe(100);
    expect(snapshot.candidateWords).toBe(allowedGuesses.length - 2);
  });

  it("maps an after guess to the narrowing it caused", () => {
    const metrics = getBetweenGuessMetrics(stateWithRange(), guessAt(13, "after"));

    expect(metrics).toMatchObject({
      metricsVersion: BETWEEN_METRICS_VERSION,
      guessNumber: 1,
      direction: "after",
      rankPercent: getWordPercent(allowedGuesses[13]),
      positionInIntervalPercent: 30,
      candidateWordsBefore: 9,
      candidateWordsAfter: 6,
      eliminatedWords: 3,
      eliminatedPercent: 33.3,
      revealedLetters: 0,
    });
    expect(metrics.intervalPercentAfter).toBeLessThan(metrics.intervalPercentBefore);
  });

  it("maps a before guess to the narrowing it caused", () => {
    const metrics = getBetweenGuessMetrics(stateWithRange(), guessAt(17, "before"));

    expect(metrics).toMatchObject({
      direction: "before",
      positionInIntervalPercent: 70,
      candidateWordsBefore: 9,
      candidateWordsAfter: 6,
      eliminatedWords: 3,
    });
  });

  it("closes the interval on a hit", () => {
    const metrics = getBetweenGuessMetrics(stateWithRange(), guessAt(15, "hit"));

    expect(metrics).toMatchObject({
      direction: "hit",
      positionInIntervalPercent: 50,
      candidateWordsBefore: 9,
      candidateWordsAfter: 0,
      intervalPercentAfter: 0,
      eliminatedPercent: 100,
      eliminatedWords: 9,
    });
  });

  it("increments the guess number and carries revealed letters", () => {
    const state: BetweenState = {
      ...stateWithRange(),
      guesses: [guessAt(13, "after")],
      revealedHintIndices: [0, 2],
    };
    state.lowerBound = allowedGuesses[13];

    const metrics = getBetweenGuessMetrics(state, guessAt(17, "before"));

    expect(metrics).toMatchObject({
      guessNumber: 2,
      revealedLetters: 2,
      candidateWordsBefore: 6,
      candidateWordsAfter: 3,
    });
  });

  it("captures rejected submissions without the guess word", () => {
    const state: BetweenState = { ...stateWithRange(), guesses: [guessAt(13, "after")] };

    expect(getBetweenRejectMetrics(state, "wrong_length", "  haus ")).toEqual({
      metricsVersion: BETWEEN_METRICS_VERSION,
      rule: "wrong_length",
      letterCount: 4,
      guessNumber: 2,
      intervalPercent: getBetweenIntervalSnapshot(state).intervalPercent,
      candidateWords: 9,
      revealedLetters: 0,
    });
  });
});
