import { describe, expect, it } from "vitest";

import { doppelPuzzles } from "./content";
import {
  DOPPEL_METRICS_VERSION,
  getDoppelCanonicalAnswerLength,
  getDoppelHintMetrics,
  getDoppelRejectMetrics,
  getDoppelSolutionMetrics,
} from "./stats";
import type { DoppelHint, DoppelPuzzle, DoppelState } from "./types";

function makePuzzle(solutions: DoppelPuzzle["solutions"], hints: DoppelHint[] = []): DoppelPuzzle {
  return {
    id: "doppel-test",
    version: 1,
    leftWord: "Test",
    rightWord: "Fall",
    solutions,
    difficulty: "medium",
    hints,
  };
}

function makeState(overrides: Partial<DoppelState> = {}): DoppelState {
  return {
    puzzleId: "doppel-test",
    guesses: [],
    unlockedHints: 0,
    status: "playing",
    ...overrides,
  };
}

const canonical = { answer: "Spiel", leftCompound: "Testspiel", rightCompound: "Spielball" };
const alternative = { answer: "Partie", leftCompound: "Testpartie", rightCompound: "Partieball" };

describe("doppel stats metrics", () => {
  it("uses the canonical solution for the session answer length", () => {
    expect(getDoppelCanonicalAnswerLength(makePuzzle([canonical, alternative]))).toBe(5);
    expect(getDoppelCanonicalAnswerLength(makePuzzle([]))).toBe(0);
  });

  it("captures a canonical solution submission", () => {
    const puzzle = makePuzzle([canonical, alternative], [
      { type: "length", value: 5 },
      { type: "first_letter", value: "s" },
      { type: "definition", value: "Etwas zum Spielen." },
    ]);
    const metrics = getDoppelSolutionMetrics(puzzle, makeState({ guesses: ["haus"], unlockedHints: 1 }), 0);

    expect(metrics).toEqual({
      metricsVersion: DOPPEL_METRICS_VERSION,
      guessNumber: 2,
      solutionCount: 2,
      solutionIndex: 0,
      isCanonicalSolution: true,
      answerLength: 5,
      canonicalAnswerLength: 5,
      hintsUnlocked: 1,
      hintsAvailable: 3,
    });
  });

  it("distinguishes an alternative valid solution from the canonical one", () => {
    const metrics = getDoppelSolutionMetrics(makePuzzle([canonical, alternative]), makeState(), 1);

    expect(metrics).toMatchObject({
      guessNumber: 1,
      solutionCount: 2,
      solutionIndex: 1,
      isCanonicalSolution: false,
      answerLength: 6,
      canonicalAnswerLength: 5,
    });
  });

  it("captures rejected submissions with a stable rule and normalized length", () => {
    const puzzle = makePuzzle([canonical], [
      { type: "length", value: 5 },
      { type: "first_letter", value: "s" },
    ]);
    const state = makeState({ guesses: ["haus", "maus"], unlockedHints: 1 });

    expect(getDoppelRejectMetrics(puzzle, state, "unknown_solution", "  Straße ")).toEqual({
      metricsVersion: DOPPEL_METRICS_VERSION,
      rule: "unknown_solution",
      normalizedLength: 7,
      guessNumber: 3,
      hintsUnlocked: 1,
      hintsAvailable: 2,
    });
  });

  it("enriches hint events with ordinal and type but never stores hint values", () => {
    const letterHint: DoppelHint = { type: "letter", index: 3, value: "e" };
    const definitionHint: DoppelHint = { type: "definition", value: "Etwas zum Spielen." };
    const puzzle = makePuzzle([canonical], [
      { type: "length", value: 5 },
      letterHint,
      definitionHint,
    ]);
    const letterMetrics = getDoppelHintMetrics(puzzle, makeState({ guesses: ["haus"], unlockedHints: 2 }), letterHint, "ad");
    const definitionMetrics = getDoppelHintMetrics(puzzle, makeState({ guesses: ["haus"], unlockedHints: 3 }), definitionHint, "earned");

    expect(letterMetrics).toEqual({
      metricsVersion: DOPPEL_METRICS_VERSION,
      source: "ad",
      type: "letter",
      ordinal: 2,
      hintsUnlocked: 2,
      hintsAvailable: 3,
      guessesSoFar: 1,
      letterIndex: 3,
    });
    expect(definitionMetrics).toMatchObject({ type: "definition", ordinal: 3 });
    expect(letterMetrics).not.toHaveProperty("value");
    expect(definitionMetrics).not.toHaveProperty("value");
    expect(JSON.stringify(definitionMetrics)).not.toContain("Etwas zum Spielen.");
  });

  it("supports the curated puzzle shape without changing stored hints", () => {
    const puzzle = doppelPuzzles[0];
    const hint = puzzle.hints?.[0];

    expect(hint).toBeDefined();
    expect(getDoppelHintMetrics(puzzle, makeState({ unlockedHints: 1 }), hint!, "earned")).toMatchObject({
      type: "length",
      ordinal: 1,
      hintsAvailable: puzzle.hints?.length,
    });
  });
});
