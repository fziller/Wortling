import { describe, expect, it } from "vitest";
import { wabenwortPuzzles } from "./content";

describe("Wabenwort puzzle pool", () => {
  it("provides at least 720 distinct curated puzzles", () => {
    expect(wabenwortPuzzles.length).toBeGreaterThanOrEqual(720);
    expect(new Set(wabenwortPuzzles.map((puzzle) => puzzle.id)).size).toBe(wabenwortPuzzles.length);
  });

  it("does not expose excluded words as curated solutions", () => {
    const excluded = new Set(["pussy", "dildo", "porno", "heroin"]);
    for (const puzzle of wabenwortPuzzles) {
      expect(puzzle.words.filter(({ word }) => excluded.has(word))).toEqual([]);
    }
  });
});
