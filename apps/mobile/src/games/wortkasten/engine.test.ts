import { describe, expect, it } from "vitest";

import { applyHint, coveredLetters, createWortkastenState, submitWortkasten, sideOf } from "./engine";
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
  it("canonical chain covers 12 unique letters and wins", () => {
    const s = createWortkastenState(puzzle);
    let state = s;
    for (const word of puzzle.solutionWords) {
      const result = submitWortkasten(puzzle, state, word);
      expect(result.ok).toBe(true);
      if (result.ok) state = result.state;
    }
    expect(coveredLetters(puzzle, state.chain)).toBe(12);
    expect(state.status).toBe("won");
  });
  it("generated pool meets minimum 360 and all puzzles have 3-5 word canonical chains covering 12 letters", async () => {
    const { generatedWortkastenPuzzles } = await import("./generated/puzzles");
    expect(generatedWortkastenPuzzles.length).toBeGreaterThanOrEqual(360);
    for (const p of generatedWortkastenPuzzles) {
      expect(p.solutionWords.length).toBeGreaterThanOrEqual(3);
      expect(p.solutionWords.length).toBeLessThanOrEqual(5);
      expect(new Set(p.solutionWords.join("")).size).toBe(12);
      expect(p.minimumMoves).toBeLessThanOrEqual(6);
    }
  });
});

describe("Wortkasten side / input constraints", () => {
  it("sideOf maps letters to sides", () => {
    expect(sideOf(puzzle, "a")).toBe(0);
    expect(sideOf(puzzle, "d")).toBe(1);
    expect(sideOf(puzzle, "g")).toBe(2);
    expect(sideOf(puzzle, "j")).toBe(3);
  });
  it("valid word must start with previous last letter", () => {
    const s = { ...createWortkastenState(puzzle), chain: ["adg"] };
    expect(submitWortkasten(puzzle, s, "ebk").ok).toBe(false);
    expect(submitWortkasten(puzzle, s, "gje").ok).toBe(true);
  });
  it("coveredLetters counts unique letters from chain", () => {
    expect(coveredLetters(puzzle, ["adg"])).toBe(3);
    expect(coveredLetters(puzzle, ["adg", "gje"])).toBe(5);
  });
});
