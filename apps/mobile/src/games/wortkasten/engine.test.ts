import { describe, expect, it } from "vitest";

import { applyHint, coveredLetters, createWortkastenState, submitWortkasten, sideOf } from "./engine";
import { wortkastenAllowedWords } from "./content";
import type { WortkastenPuzzle } from "./types";

const puzzle: WortkastenPuzzle = {
  id: "test", version: 1,
  sides: [["a", "b", "c"], ["d", "e", "f"], ["g", "h", "i"], ["j", "k", "l"]],
  solutionWords: ["adgj", "jebh", "hkcf", "fila"], minimumMoves: 4, difficulty: "hard",
};
const allowedWords = new Set(puzzle.solutionWords);

describe("Wortkasten engine", () => {
  it("accepts a valid first word", () => {
    const s = createWortkastenState(puzzle);
    const r = submitWortkasten(puzzle, s, "adgj", allowedWords);
    expect(r.ok).toBe(true);
    expect(r.state.chain).toEqual(["adgj"]);
  });
  it("rejects a word using two adjacent letters from one side", () => {
    expect(submitWortkasten(puzzle, createWortkastenState(puzzle), "abe", new Set([...allowedWords, "abe"])).ok).toBe(false);
  });
  it("requires the next word to connect", () => {
    const s = { ...createWortkastenState(puzzle), chain: ["adgj"] };
    const r = submitWortkasten(puzzle, s, "hkcf", allowedWords);
    expect(r.ok).toBe(false);
  });
  it("rejects duplicate words", () => {
    const s = { ...createWortkastenState(puzzle), chain: ["adgj"] };
    const r = submitWortkasten(puzzle, s, "adgj", allowedWords);
    expect(r.ok).toBe(false);
  });
  it("wins after all twelve letters are covered", () => {
    let state = createWortkastenState(puzzle);
    for (const word of puzzle.solutionWords) {
      const result = submitWortkasten(puzzle, state, word, allowedWords);
      expect(result.ok).toBe(true);
      if (result.ok) state = result.state;
    }
    expect(coveredLetters(puzzle, state.chain)).toBe(12);
    expect(state.status).toBe("won");
  });
  it("rejects unknown words", () => {
    const r = submitWortkasten(puzzle, createWortkastenState(puzzle), "unbekannt", allowedWords);
    expect(r.ok).toBe(false);
  });
  it("requires at least four letters", () => {
    expect(submitWortkasten(puzzle, createWortkastenState(puzzle), "adg", new Set(["adg"])).ok).toBe(false);
  });
  it("accepts a dictionary word when it fits the board, independent of generated hint candidates", () => {
    const bachPuzzle: WortkastenPuzzle = {
      id: "bach", version: 1,
      sides: [["a", "e", "i"], ["c", "g", "r"], ["b", "n", "t"], ["f", "h", "k"]],
      solutionWords: ["abartig", "gackern", "nach", "hangar", "referat"], minimumMoves: 3, difficulty: "medium",
    };
    expect(wortkastenAllowedWords).toContain("bach");
    expect(submitWortkasten(bachPuzzle, createWortkastenState(bachPuzzle), "bach", wortkastenAllowedWords).ok).toBe(true);
  });
  it("adds an extending word as hint", () => {
    const result = applyHint(puzzle, createWortkastenState(puzzle), puzzle.solutionWords, {});
    expect(result.chain).toEqual(["adgj"]);
  });
  it("uses a non-canonical continuation when the player left the example chain", () => {
    const state = { ...createWortkastenState(puzzle), chain: ["adgj"] };
    const result = applyHint(puzzle, state, ["jbeh", ...puzzle.solutionWords], { j: [0, 1] });
    expect(result.chain).toEqual(["adgj", "jbeh"]);
  });
  it("canonical chain covers 12 unique letters and wins", () => {
    const s = createWortkastenState(puzzle);
    let state = s;
    for (const word of puzzle.solutionWords) {
      const result = submitWortkasten(puzzle, state, word, allowedWords);
      expect(result.ok).toBe(true);
      if (result.ok) state = result.state;
    }
    expect(coveredLetters(puzzle, state.chain)).toBe(12);
    expect(state.status).toBe("won");
  });
  it("generated pool meets minimum 720 and all puzzles have 3-5 word canonical chains covering 12 letters", async () => {
    const { generatedWortkastenPuzzles } = await import("./generated/puzzles");
    expect(generatedWortkastenPuzzles.length).toBeGreaterThanOrEqual(720);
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
    const s = { ...createWortkastenState(puzzle), chain: ["adgj"] };
    expect(submitWortkasten(puzzle, s, "hkcf", allowedWords).ok).toBe(false);
    expect(submitWortkasten(puzzle, s, "jebh", allowedWords).ok).toBe(true);
  });
  it("coveredLetters counts unique letters from chain", () => {
    expect(coveredLetters(puzzle, ["adgj"])).toBe(4);
    expect(coveredLetters(puzzle, ["adgj", "jebh"])).toBe(7);
  });
});
