import { describe, expect, it } from "vitest";

import { applyHint, coveredLetters, createWortkastenState, submitWortkasten } from "./engine";
import type { WortkastenPuzzle } from "./types";

const puzzle: WortkastenPuzzle = {
  id: "test", version: 1,
  sides: [["a", "b", "c"], ["d", "e", "f"], ["g", "h", "i"], ["j", "k", "l"]],
  allowedWords: ["adg", "gje", "ebk", "kcl", "lfi", "ifh"], solutionWords: ["adg", "gje", "ebk", "kcl", "lfi", "ifh"], minimumMoves: 6, difficulty: "hard",
};

describe("Wortkasten engine", () => {
  it("accepts a valid first word", () => {
    const s = createWortkastenState(puzzle);
    const r = submitWortkasten(puzzle, s, "adg");
    expect(r.ok).toBe(true);
    expect(r.state.chain).toEqual(["adg"]);
  });
  it("rejects a word using two adjacent letters from one side", () => {
    const invalidPuzzle = { ...puzzle, allowedWords: [...puzzle.allowedWords, "abe"] };
    expect(submitWortkasten(invalidPuzzle, createWortkastenState(invalidPuzzle), "abe").ok).toBe(false);
  });
  it("requires the next word to connect", () => {
    const s = { ...createWortkastenState(puzzle), chain: ["adg"] };
    const r = submitWortkasten(puzzle, s, "ebk");
    expect(r.ok).toBe(false);
  });
  it("rejects duplicate words", () => {
    const s = { ...createWortkastenState(puzzle), chain: ["adg"] };
    const r = submitWortkasten(puzzle, s, "adg");
    expect(r.ok).toBe(false);
  });
  it("wins after all twelve letters are covered", () => {
    let state = createWortkastenState(puzzle);
    for (const word of puzzle.solutionWords) {
      const result = submitWortkasten(puzzle, state, word);
      expect(result.ok).toBe(true);
      if (result.ok) state = result.state;
    }
    expect(coveredLetters(puzzle, state.chain)).toBe(12);
    expect(state.status).toBe("won");
  });
  it("rejects unknown words", () => {
    const r = submitWortkasten(puzzle, createWortkastenState(puzzle), "unbekannt");
    expect(r.ok).toBe(false);
  });
  it("adds an extending word as hint", () => {
    const result = applyHint(puzzle, createWortkastenState(puzzle));
    expect(result.chain).toEqual(["adg"]);
  });
});
