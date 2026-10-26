import { describe, expect, it } from "vitest";

import { applyWortleiterHint, createWortleiterState, findWortleiterRoute, getWortleiterHintWord, getWortleiterOptimalPath, isValidTransition, revealWortleiterSolution, submitWortleiterGuess, undoWortleiterStep } from "./engine";
import type { WortleiterPuzzle, WortleiterState } from "./types";

const puzzle: WortleiterPuzzle = {
  id: "test",
  version: 1,
  startWord: "haus",
  targetWord: "mais",
  wordLength: 4,
  optimalSteps: 2,
  difficulty: "easy",
  solution: ["haus", "maus", "mais"]
};

describe("wortleiter engine", () => {
  it("validates exactly one changed letter", () => {
    expect(isValidTransition("HAUS", "maus")).toBe(true);
    expect(isValidTransition("maus", "mais")).toBe(true);
    expect(isValidTransition("haus", "mist")).toBe(false);
    expect(isValidTransition("haus", "haus")).toBe(false);
    expect(isValidTransition("haus", "hause")).toBe(false);
  });

  it("handles umlauts natively", () => {
    expect(isValidTransition("böse", "bose")).toBe(true);
    expect(isValidTransition("böse", "boese")).toBe(false);
  });

  it("rejects invalid words, repeats, and multi-letter changes", () => {
    const state = createWortleiterState(puzzle);
    const invalidWord = submitWortleiterGuess(puzzle, state, "zzzz");
    const sameWord = submitWortleiterGuess(puzzle, state, "haus");
    const tooManyLetters = submitWortleiterGuess(puzzle, state, "mist");
    const first = submitWortleiterGuess(puzzle, state, "maus");
    const repeated = submitWortleiterGuess(puzzle, first.state, "haus");

    expect(invalidWord.ok).toBe(false);
    if (invalidWord.ok) throw new Error("invalidWord unexpectedly succeeded");
    expect(invalidWord.reason).toBe("Unbekanntes Wort.");
    expect(sameWord.ok).toBe(false);
    if (sameWord.ok) throw new Error("sameWord unexpectedly succeeded");
    expect(sameWord.reason).toBe("Du musst einen Buchstaben ändern.");
    expect(tooManyLetters.ok).toBe(false);
    if (tooManyLetters.ok) throw new Error("tooManyLetters unexpectedly succeeded");
    expect(tooManyLetters.reason).toBe("Ändere genau einen Buchstaben.");
    expect(repeated.ok).toBe(false);
    if (repeated.ok) throw new Error("repeated unexpectedly succeeded");
    expect(repeated.reason).toBe("Dieses Wort hast du schon benutzt.");
  });

  it("accepts a valid path and wins on target", () => {
    const first = submitWortleiterGuess(puzzle, createWortleiterState(puzzle), "MAUS");
    const won = submitWortleiterGuess(puzzle, first.state, "mais");

    expect(first.ok).toBe(true);
    expect(won.ok).toBe(true);
    expect(won.state.words).toEqual(["haus", "maus", "mais"]);
    expect(won.state.status).toBe("won");
  });

  it("accepts German words blocked by the English-frequency review before the override", () => {
    const fromBaut = createWortleiterState({ ...puzzle, startWord: "baut" });
    const fromLaut = createWortleiterState({ ...puzzle, startWord: "laut" });
    expect(submitWortleiterGuess(puzzle, fromBaut, "BAST").ok).toBe(true);
    expect(submitWortleiterGuess(puzzle, fromLaut, "LAST").ok).toBe(true);
  });

  it("undo removes the last step while playing", () => {
    const state = submitWortleiterGuess(puzzle, createWortleiterState(puzzle), "maus").state;

    expect(undoWortleiterStep(state).words).toEqual(["haus"]);
    expect(undoWortleiterStep(createWortleiterState(puzzle)).words).toEqual(["haus"]);
  });

  it("reveal shows the known shortest path", () => {
    const state = revealWortleiterSolution(puzzle, createWortleiterState(puzzle));

    expect(state.status).toBe("revealed");
    expect(state.words).toEqual(["haus", "maus", "mais"]);
  });

  it("reveals a path from the current word instead of replacing the player's history", () => {
    const dynamicPuzzle = { ...puzzle, solution: undefined };
    const state = submitWortleiterGuess(dynamicPuzzle, createWortleiterState(dynamicPuzzle), "maus").state;
    const revealed = revealWortleiterSolution(dynamicPuzzle, state);
    expect(revealed.words.slice(0, 2)).toEqual(["haus", "maus"]);
    expect(revealed.words.at(-1)).toBe("mais");
    expect(revealed.status).toBe("revealed");
    expect(revealed.playerWords).toEqual(state.words);
  });

  it("does not offer a hint or reveal from a disconnected position", () => {
    const dynamicPuzzle = { ...puzzle, solution: undefined };
    const deadEnd = { ...createWortleiterState(dynamicPuzzle), words: ["haus", "zzzz"] };
    expect(findWortleiterRoute(dynamicPuzzle, deadEnd)).toBeNull();
    expect(getWortleiterHintWord(dynamicPuzzle, deadEnd)).toBeNull();
    expect(revealWortleiterSolution(dynamicPuzzle, deadEnd)).toBe(deadEnd);
  });

  it("adds a valid next hint step toward the target", () => {
    const state = createWortleiterState(puzzle);
    const hint = getWortleiterHintWord(puzzle, state);
    const next = applyWortleiterHint(puzzle, state);

    expect(hint).toBeTruthy();
    expect(next.words).toHaveLength(2);
    expect(isValidTransition("haus", next.words[1])).toBe(true);
  });

  it("persists and restores the full ladder state", () => {
    const state: WortleiterState = submitWortleiterGuess(puzzle, createWortleiterState(puzzle), "maus").state;
    const restored = JSON.parse(JSON.stringify(state)) as WortleiterState;

    expect(restored).toEqual(state);
  });

  it("keeps an old precomputed route usable when the dynamic graph cannot reach it", () => {
    const legacyPuzzle: WortleiterPuzzle = { ...puzzle, targetWord: "zzzz", solution: ["haus", "maus", "zzzz"] };
    const state = createWortleiterState(legacyPuzzle);

    expect(findWortleiterRoute(legacyPuzzle, state)).toEqual(["haus", "maus", "zzzz"]);
    expect(getWortleiterOptimalPath(legacyPuzzle)).toBeNull();
    expect(revealWortleiterSolution(legacyPuzzle, state).words).toEqual(["haus", "maus", "zzzz"]);
  });

  it("exposes the shortest path between two generated endpoints", () => {
    const path = getWortleiterOptimalPath({ ...puzzle, id: "wind-herd", startWord: "wind", targetWord: "herd", optimalSteps: 3, solution: undefined });

    expect(path).toHaveLength(4);
    expect(path?.at(0)).toBe("wind");
    expect(path?.at(-1)).toBe("herd");
    for (let index = 1; index < (path?.length ?? 0); index += 1) {
      expect(isValidTransition(path![index - 1]!, path![index]!)).toBe(true);
    }
  });

  it("uses the real accepted-word optimum for RIFF to MEER", () => {
    const route = getWortleiterOptimalPath({ ...puzzle, startWord: "riff", targetWord: "meer", optimalSteps: 5, solution: undefined });
    expect(route).toHaveLength(6);
    expect(route?.at(0)).toBe("riff");
    expect(route?.at(-1)).toBe("meer");
  });

  it("prefers the more familiar shortest path without changing its length", () => {
    // "wind>wend>werd>herd" and "wind>wird>werd>herd" are both three steps;
    // frequency metadata ranks the second one higher.
    const path = getWortleiterOptimalPath({ ...puzzle, startWord: "wind", targetWord: "herd", optimalSteps: 3, solution: undefined });

    expect(path).toEqual(["wind", "wird", "werd", "herd"]);
  });

  it("has no optimal path when a puzzle is disconnected", () => {
    expect(getWortleiterOptimalPath({ ...puzzle, startWord: "zzzz", targetWord: "mais", solution: undefined })).toBeNull();
  });

  it("keeps hints off used words and dead ends", () => {
    const detourPuzzle: WortleiterPuzzle = { ...puzzle, startWord: "ader", targetWord: "dieb", optimalSteps: 6, solution: undefined };
    const state: WortleiterState = { ...createWortleiterState(detourPuzzle), words: ["ader", "aper", "aser", "user"] };
    const route = findWortleiterRoute(detourPuzzle, state);

    expect(route?.at(0)).toBe("user");
    expect(route?.at(-1)).toBe("dieb");
    expect(route?.slice(1).some((word) => state.words.includes(word))).toBe(false);
    expect(getWortleiterHintWord(detourPuzzle, state)).not.toBe("aser");
    for (let index = 1; index < (route?.length ?? 0); index += 1) {
      expect(isValidTransition(route![index - 1]!, route![index]!)).toBe(true);
    }
  });
});
