import { describe, expect, it } from "vitest";

import { getWordLength, supportedWordLengths } from "../wordLengths";

import { guessWords, wortcodeTargetsByLength } from "./content";
import { createWortcodePuzzle, getWortcodeDifficulty, getWortcodeMaxAttempts, restoreWortcodePuzzle } from "./daily";
import { createWortcodeState, evaluateGuess, getWortcodeEffectiveMarks, getWortcodeHintPosition, submitWortcodeGuess, toggleWortcodeLetterMark } from "./engine";
import type { WortcodeState } from "./types";

const puzzle = createWortcodePuzzle("banane", 6, "test");

describe("wortcode engine", () => {
  it("scores exact matches", () => {
    expect(evaluateGuess("banane", "banane")).toEqual({ exactMatches: 6, misplacedMatches: 0 });
    expect(evaluateGuess("ampel", "ampel")).toEqual({ exactMatches: 5, misplacedMatches: 0 });
    expect(evaluateGuess("abstand", "abstand")).toEqual({ exactMatches: 7, misplacedMatches: 0 });
  });

  it("scores the help example", () => {
    expect(evaluateGuess("katze", "raten")).toEqual({ exactMatches: 2, misplacedMatches: 1 });
  });

  it("handles duplicate letters without reusing target letters", () => {
    expect(evaluateGuess("banane", "ananas")).toEqual({ exactMatches: 0, misplacedMatches: 4 });
    expect(evaluateGuess("massee", "assess")).toEqual({ exactMatches: 1, misplacedMatches: 3 });
    expect(evaluateGuess("ballast", "abstand")).toEqual({ exactMatches: 1, misplacedMatches: 4 });
  });

  it("supports configured word lengths, attempts, and difficulty", () => {
    const cases = [
      [5, "ampel", 7, "easy"],
      [6, "banane", 8, "medium"],
      [7, "abstand", 9, "hard"],
    ] as const;

    for (const [wordLength, answer, maxAttempts, difficulty] of cases) {
      const nextPuzzle = createWortcodePuzzle(answer, wordLength, `test-${wordLength}`);
      const result = submitWortcodeGuess(nextPuzzle, createWortcodeState(nextPuzzle), answer);

      expect(nextPuzzle.maxAttempts).toBe(maxAttempts);
      expect(nextPuzzle.difficulty).toBe(difficulty);
      expect(getWortcodeMaxAttempts(wordLength)).toBe(maxAttempts);
      expect(getWortcodeDifficulty(wordLength)).toBe(difficulty);
      expect(result.state.status).toBe("won");
    }
  });

  it("rejects wrong length, invalid words, and repeated guesses", () => {
    const state = createWortcodeState(puzzle);
    const wrongLength = submitWortcodeGuess(puzzle, state, "haus");
    const invalid = submitWortcodeGuess(puzzle, state, "xxxxxx");
    const first = submitWortcodeGuess(puzzle, state, "ananas");
    const repeated = submitWortcodeGuess(puzzle, first.state, "ananas");

    expect(wrongLength.ok).toBe(false);
    expect(invalid.ok).toBe(false);
    expect(first.ok).toBe(true);
    expect(repeated.ok).toBe(false);
    expect(repeated.state.guesses).toHaveLength(1);
  });

  it("wins and loses", () => {
    expect(submitWortcodeGuess(puzzle, createWortcodeState(puzzle), "banane").state.status).toBe("won");

    let state = createWortcodeState({ ...puzzle, maxAttempts: 1 });
    state = submitWortcodeGuess({ ...puzzle, maxAttempts: 1 }, state, "ananas").state;

    expect(state.status).toBe("lost");
  });

  it("allows a later solve when continuation ignores the attempt limit", () => {
    const limited = { ...puzzle, maxAttempts: 1 };
    const lost = submitWortcodeGuess(limited, createWortcodeState(limited), "ananas").state;
    const continued = { ...lost, status: "playing" as const };
    expect(submitWortcodeGuess(limited, continued, "banane", { ignoreAttemptLimit: true }).state.status).toBe("won");
  });

  it("keeps curated guesses at the configured length", () => {
    expect(guessWords.every((word) => supportedWordLengths.some((length) => length === getWordLength(word)))).toBe(true);
    for (const length of [5, 6, 7] as const) {
      expect(wortcodeTargetsByLength[length]?.every((word) => getWordLength(word) === length)).toBe(true);
    }
  });

  it("toggles manual letter marks without changing scoring", () => {
    const guessed = submitWortcodeGuess(puzzle, createWortcodeState(puzzle), "ananas").state;
    const included = toggleWortcodeLetterMark(guessed, 0, 1);
    const exact = toggleWortcodeLetterMark(included, 0, 1);
    const excluded = toggleWortcodeLetterMark(exact, 0, 1);
    const cleared = toggleWortcodeLetterMark(excluded, 0, 1);

    expect(included.guesses[0].marks?.[1]).toBe("included");
    expect(exact.guesses[0].marks?.[1]).toBe("exact");
    expect(excluded.guesses[0].marks?.[1]).toBe("excluded");
    expect(cleared.guesses[0].marks?.[1]).toBe("none");
    expect(cleared.guesses[0].exactMatches).toBe(0);
    expect(toggleWortcodeLetterMark(cleared, 99, 0)).toBe(cleared);
  });

  it("automatically marks only uniformly absent or misplaced guesses", () => {
    const absent = { ...createWortcodeState(puzzle), guesses: [] };
    const absentPuzzle = { ...puzzle, answer: "xxxxxx" };
    const misplacedPuzzle = { ...puzzle, answer: "enaban" };
    const red = submitWortcodeGuess(absentPuzzle, absent, "banane");
    const yellow = submitWortcodeGuess(misplacedPuzzle, absent, "banane");
    const mixed = submitWortcodeGuess(puzzle, absent, "ananas");

    expect(red.ok && red.guess.marks).toEqual(Array(6).fill("excluded"));
    expect(yellow.ok && yellow.guess.marks).toEqual(Array(6).fill("included"));
    expect(mixed.ok && mixed.guess.marks).toBeUndefined();
    expect(red.ok && getWortcodeEffectiveMarks(toggleWortcodeLetterMark(red.state, 0, 0))[0][0]).toBe("none");
  });

  it("applies manual red marks by letter and green marks by position", () => {
    let state = {
      ...createWortcodeState(puzzle),
      guesses: [
        { value: "ananas", exactMatches: 0, misplacedMatches: 4 },
        { value: "ampeln", exactMatches: 0, misplacedMatches: 2 },
      ],
    };

    state = toggleWortcodeLetterMark(state, 0, 0);
    state = toggleWortcodeLetterMark(state, 0, 0);
    state = toggleWortcodeLetterMark(state, 0, 1);
    state = toggleWortcodeLetterMark(state, 0, 1);
    state = toggleWortcodeLetterMark(state, 0, 1);

    expect(getWortcodeEffectiveMarks(state)).toEqual([
      ["exact", "excluded", "none", "excluded", "none", "none"],
      ["exact", "none", "none", "none", "none", "excluded"],
    ]);

    state = toggleWortcodeLetterMark(state, 1, 5);

    expect(getWortcodeEffectiveMarks(state)).toEqual([
      ["exact", "none", "none", "none", "none", "none"],
      ["exact", "none", "none", "none", "none", "none"],
    ]);
  });

  it("does not hint positions already marked green", () => {
    const state: WortcodeState = {
      ...createWortcodeState(puzzle),
      guesses: [{ value: "ananas", exactMatches: 0, misplacedMatches: 4, marks: ["none", "none", "exact", "none", "none", "none"] }],
    };

    expect(getWortcodeHintPosition(puzzle, state, () => 0.4)).toBe(3);
  });

  it("restores old persisted puzzles without wordLength", () => {
    expect(restoreWortcodePuzzle({ id: "old", version: 1, answer: "banane", maxAttempts: 8, difficulty: "medium" })).toMatchObject({ wordLength: 6, maxAttempts: 8 });
    expect(restoreWortcodePuzzle({ id: "bad", answer: "haus" })).toBeNull();
  });
});
