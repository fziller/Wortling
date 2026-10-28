import { describe, expect, it } from "vitest";

import { createWortkastenState, submitWortkasten } from "../engine";
import type { WortkastenPuzzle } from "../types";
import { generatedWortkastenPuzzles } from "./puzzles";

describe("Wortkasten generator invariants", () => {
  it("each puzzle has 12 unique letters across 4 sides", () => {
    for (const p of generatedWortkastenPuzzles) {
      const all = p.sides.flat();
      expect(all.length).toBe(12);
      expect(new Set(all).size).toBe(12);
    }
  });
  it("stores a valid winning canonical chain", () => {
    for (const source of generatedWortkastenPuzzles) {
      const puzzle = { ...source, version: 1 } as unknown as WortkastenPuzzle;
      let state = createWortkastenState(puzzle);
      for (const word of puzzle.solutionWords) {
        const result = submitWortkasten(puzzle, state, word, new Set(puzzle.solutionWords));
        expect(result.ok).toBe(true);
        if (result.ok) state = result.state;
      }
      expect(state.status).toBe("won");
    }
  });
  it("stores a positive minimum move count", () => {
    for (const p of generatedWortkastenPuzzles) {
      expect(p.minimumMoves).toBeGreaterThanOrEqual(1);
    }
  });
  it("contains a useful puzzle pool", () => {
    expect(generatedWortkastenPuzzles.length).toBeGreaterThanOrEqual(360);
    expect(new Set(generatedWortkastenPuzzles.map((puzzle) => puzzle.id)).size).toBe(generatedWortkastenPuzzles.length);
    for (const puzzle of generatedWortkastenPuzzles) {
      expect(new Set(puzzle.solutionWords).size).toBe(puzzle.solutionWords.length);
      expect(puzzle.solutionWords.length).toBeGreaterThanOrEqual(3);
      expect(puzzle.solutionWords.length).toBeLessThanOrEqual(5);
    }
  });
  it("spreads boards across many distinct 12-letter sets", () => {
    // Boards that share a letter set read as "the same board again", so the
    // pool must stay diverse beyond side layouts.
    const letterSets = new Set(generatedWortkastenPuzzles.map((puzzle) => [...puzzle.sides.flat()].sort().join("")));
    expect(letterSets.size).toBeGreaterThanOrEqual(300);
    expect(letterSets.size).toBe(generatedWortkastenPuzzles.length);
  });
});
