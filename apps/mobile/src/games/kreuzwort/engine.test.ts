import { describe, expect, it } from "vitest";
import { crosswordPuzzles } from "./generated/puzzles";
import { lockedCells, solved, wordCells, writeCell } from "./engine";

describe("crossword puzzles", () => {
  it("locks only correctly checked words, including shared cells", () => {
    const puzzle = { id: "test", version: 1, rows: 2, cols: 2, words: [
      { word: "IM", clue: "", row: 0, col: 0, vertical: false },
      { word: "IN", clue: "", row: 0, col: 0, vertical: true },
    ] };
    const cells = { "0,0": "I", "0,1": "M", "1,0": "X" };
    expect([...lockedCells(puzzle, cells, [0, 1])]).toEqual(["0,0", "0,1"]);
    expect([...lockedCells(puzzle, cells, [])]).toEqual([]);
    expect([...lockedCells(puzzle, { ...cells, "0,1": "X" }, [0])]).toEqual([]);
  });

  it("recognizes lowercase i and completes only when every crossing is correct", () => {
    const puzzle = { id: "test", version: 1, rows: 2, cols: 2, words: [
      { word: "IM", clue: "", row: 0, col: 0, vertical: false },
      { word: "IN", clue: "", row: 0, col: 0, vertical: true },
    ] };
    const cells = writeCell(writeCell(writeCell({}, "0,0", "i"), "0,1", "m"), "1,0", "n");
    expect(cells["0,0"]).toBe("I");
    expect(solved(puzzle, cells)).toBe(true);
    expect(solved(puzzle, writeCell(cells, "0,0", ""))).toBe(false);
  });

  it("contains connected, bounded words without invalid overlaps or adjacent stray words", () => {
    expect(crosswordPuzzles.length).toBeGreaterThanOrEqual(100);
    for (const puzzle of crosswordPuzzles) {
      const cells = new Map<string, { letter: string; directions: boolean[] }>();
      for (const word of puzzle.words) {
        expect(word.clue.length).toBeGreaterThan(0);
        for (const [index, key] of wordCells(word).entries()) {
          const [row, col] = key.split(",").map(Number);
          expect(row).toBeGreaterThanOrEqual(0); expect(row).toBeLessThan(puzzle.rows);
          expect(col).toBeGreaterThanOrEqual(0); expect(col).toBeLessThan(puzzle.cols);
          const prior = cells.get(key);
          if (prior) {
            expect(prior.letter).toBe(word.word[index]);
            expect(prior.directions).not.toContain(word.vertical);
            prior.directions.push(word.vertical);
          } else cells.set(key, { letter: word.word[index]!, directions: [word.vertical] });
        }
      }
      expect(new Set(puzzle.words.map((word) => word.word)).size).toBe(puzzle.words.length);
      for (const word of puzzle.words) {
        const dr = word.vertical ? 1 : 0, dc = word.vertical ? 0 : 1;
        expect(cells.has(`${word.row - dr},${word.col - dc}`)).toBe(false);
        expect(cells.has(`${word.row + dr * word.word.length},${word.col + dc * word.word.length}`)).toBe(false);
        for (let index = 0; index < word.word.length; index++) {
          const row = word.row + dr * index, col = word.col + dc * index;
          const cell = cells.get(`${row},${col}`)!;
          if (cell.directions.length === 2) continue;
          expect(cells.has(`${row + dc},${col + dr}`)).toBe(false);
          expect(cells.has(`${row - dc},${col - dr}`)).toBe(false);
        }
      }
      const connected = new Set([0]);
      for (let pass = 0; pass < puzzle.words.length; pass++) {
        for (const [i, word] of puzzle.words.entries()) {
          if (connected.has(i)) continue;
          if ([...connected].some((j) => wordCells(puzzle.words[j]!).some((key) => wordCells(word).includes(key)))) connected.add(i);
        }
      }
      expect(connected.size).toBe(puzzle.words.length);
      const answer = Object.fromEntries([...cells].map(([key, cell]) => [key, cell.letter]));
      expect(solved(puzzle, answer)).toBe(true);
      expect(solved(puzzle, writeCell(answer, wordCells(puzzle.words[0]!)[0]!, ""))).toBe(false);
    }
  });
});
