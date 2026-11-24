import { describe, expect, it } from "vitest";
import { findWord, wordCells, type SearchPuzzle } from "./engine";
import { wortsuchePuzzles } from "./generated/puzzles";

describe("Wortsuche", () => {
  it("recognizes both selection directions", () => {
    const puzzle: SearchPuzzle = { id: "test", version: 1, grid: ["ABC", "DEF", "GHI"], words: [{ word: "AEI", row: 0, col: 0, dr: 1, dc: 1 }] };
    expect(findWord(puzzle, { row: 0, col: 0 }, { row: 2, col: 2 })).toBe(0);
    expect(findWord(puzzle, { row: 2, col: 2 }, { row: 0, col: 0 })).toBe(0);
    expect(findWord(puzzle, { row: 0, col: 0 }, { row: 1, col: 1 })).toBe(-1);
  });

  it("ships 1000 distinct playable boards", () => {
    expect(wortsuchePuzzles).toHaveLength(1000);
    expect(new Set(wortsuchePuzzles.map((puzzle) => puzzle.id)).size).toBe(1000);
    for (const puzzle of wortsuchePuzzles) {
      expect(puzzle.grid).toHaveLength(10);
      expect(puzzle.grid.join("")).toMatch(/^[A-Z]+$/);
      expect(puzzle.words).toHaveLength(8);
      const allCells = puzzle.words.flatMap(wordCells).map(({ row, col }) => `${row},${col}`);
      expect(new Set(allCells.filter((cell, i) => allCells.indexOf(cell) !== i)).size).toBeGreaterThanOrEqual(3);
      for (const word of puzzle.words) {
        expect(wordCells(word).map(({ row, col }) => puzzle.grid[row]?.[col]).join("")).toBe(word.word);
      }
    }
  });
});
