import { describe, expect, it } from "vitest";

import {
  getWortschmelzeGuessMetrics,
  getWortschmelzeHintMetrics,
  getWortschmelzeRejectMetrics,
  getWortschmelzeTopology,
  WORTSCHMELZE_METRICS_VERSION,
} from "./stats";
import type { WortschmelzeGuess, WortschmelzePuzzle, WortschmelzeState } from "./types";

function makePuzzle(overrides: Partial<WortschmelzePuzzle> = {}): WortschmelzePuzzle {
  return {
    id: "wortschmelze-test",
    version: 1,
    answer: "albumbau",
    left: "album",
    right: "umbau",
    overlap: "um",
    wordLength: 8,
    maxAttempts: 6,
    ...overrides,
  };
}

function makeGuess(marks: WortschmelzeGuess["marks"], value = "albumbau"): WortschmelzeGuess {
  return { value, marks };
}

function makeState(guesses: WortschmelzeGuess[], overrides: Partial<WortschmelzeState> = {}): WortschmelzeState {
  return {
    puzzleId: "wortschmelze-test",
    guesses,
    status: "playing",
    ...overrides,
  };
}

describe("wortschmelze stats metrics", () => {
  it("reports the merge topology as lengths without target words", () => {
    const puzzle = makePuzzle();

    expect(getWortschmelzeTopology(puzzle)).toEqual({
      leftLength: 5,
      rightLength: 5,
      overlapLength: 2,
      answerLength: 8,
    });
  });

  it("splits an all-correct guess into left, overlap, and right segments", () => {
    const puzzle = makePuzzle();
    const guess = makeGuess(["correct", "correct", "correct", "correct", "correct", "correct", "correct", "correct"]);
    const metrics = getWortschmelzeGuessMetrics(puzzle, makeState([guess], { status: "won", revealedIndices: [0] }), guess);

    expect(metrics).toMatchObject({
      metricsVersion: WORTSCHMELZE_METRICS_VERSION,
      guessNumber: 1,
      maxAttempts: 6,
      attemptsRemaining: 5,
      progressPercent: 16.7,
      solved: true,
      status: "won",
      revealedLetters: 1,
      topology: { leftLength: 5, rightLength: 5, overlapLength: 2, answerLength: 8 },
    });
    expect(metrics.segments).toEqual({
      left: { length: 3, correct: 3, present: 0, absent: 0, correctRate: 1, presentRate: 0, absentRate: 0 },
      overlap: { length: 2, correct: 2, present: 0, absent: 0, correctRate: 1, presentRate: 0, absentRate: 0 },
      right: { length: 3, correct: 3, present: 0, absent: 0, correctRate: 1, presentRate: 0, absentRate: 0 },
    });
  });

  it("keeps the shared overlap boundary correct for mixed mark states", () => {
    const puzzle = makePuzzle();
    const guess = makeGuess(["correct", "present", "absent", "correct", "absent", "correct", "present", "absent"]);
    const metrics = getWortschmelzeGuessMetrics(puzzle, makeState([guess]), guess);

    expect(metrics.segments).toEqual({
      left: { length: 3, correct: 1, present: 1, absent: 1, correctRate: 0.333, presentRate: 0.333, absentRate: 0.333 },
      overlap: { length: 2, correct: 1, present: 0, absent: 1, correctRate: 0.5, presentRate: 0, absentRate: 0.5 },
      right: { length: 3, correct: 1, present: 1, absent: 1, correctRate: 0.333, presentRate: 0.333, absentRate: 0.333 },
    });
    expect(metrics.segments.left.absent).toBe(1);
    expect(metrics.segments.overlap.absent).toBe(1);
  });

  it("segments wider overlaps without assuming the curated two-letter case", () => {
    const puzzle = makePuzzle({
      answer: "abcdefg",
      left: "abcde",
      right: "cdefg",
      overlap: "cde",
      wordLength: 7,
    });
    const guess = makeGuess(["correct", "correct", "correct", "correct", "correct", "correct", "correct"], "abcdefg");
    const metrics = getWortschmelzeGuessMetrics(puzzle, makeState([guess], { status: "won" }), guess);

    expect(metrics.topology).toEqual({ leftLength: 5, rightLength: 5, overlapLength: 3, answerLength: 7 });
    expect(metrics.segments).toEqual({
      left: { length: 2, correct: 2, present: 0, absent: 0, correctRate: 1, presentRate: 0, absentRate: 0 },
      overlap: { length: 3, correct: 3, present: 0, absent: 0, correctRate: 1, presentRate: 0, absentRate: 0 },
      right: { length: 2, correct: 2, present: 0, absent: 0, correctRate: 1, presentRate: 0, absentRate: 0 },
    });
  });

  it("does not duplicate target words into accepted-guess metrics", () => {
    const puzzle = makePuzzle();
    const guess = makeGuess(["correct", "present", "absent", "correct", "absent", "correct", "present", "absent"]);
    const serialized = JSON.stringify(getWortschmelzeGuessMetrics(puzzle, makeState([guess]), guess));

    expect(serialized).not.toContain(puzzle.answer);
    expect(serialized).not.toContain(puzzle.left);
    expect(serialized).not.toContain(puzzle.right);
  });

  it("captures rejections with a stable rule and non-content context", () => {
    const puzzle = makePuzzle();
    const guess = makeGuess(["correct", "present", "absent", "correct", "absent", "correct", "present", "absent"]);
    const metrics = getWortschmelzeRejectMetrics(puzzle, makeState([guess], { revealedIndices: [0, 1] }), "wrong_length", "  Haus  ");

    expect(metrics).toEqual({
      metricsVersion: WORTSCHMELZE_METRICS_VERSION,
      rule: "wrong_length",
      normalizedLength: 4,
      guessNumber: 2,
      maxAttempts: 6,
      attemptsRemaining: 4,
      progressPercent: 33.3,
      revealedLetters: 2,
      topology: { leftLength: 5, rightLength: 5, overlapLength: 2, answerLength: 8 },
    });
    expect(JSON.stringify(metrics)).not.toContain("haus");
    expect(JSON.stringify(metrics)).not.toContain(puzzle.answer);
  });

  it("describes a hint by source, segment, and position without storing the letter", () => {
    const puzzle = makePuzzle();
    const guess = makeGuess(["correct", "present", "absent", "correct", "absent", "correct", "present", "absent"]);
    const metrics = getWortschmelzeHintMetrics(puzzle, makeState([guess], { revealedIndices: [0, 4] }), "ad");

    expect(metrics).toEqual({
      metricsVersion: WORTSCHMELZE_METRICS_VERSION,
      source: "ad",
      revealedLetters: 2,
      guessesSoFar: 1,
      revealedIndex: 4,
      revealedSegment: "overlap",
      revealedSegmentOffset: 1,
    });
    expect(JSON.stringify(metrics)).not.toContain(puzzle.answer);
  });
});
