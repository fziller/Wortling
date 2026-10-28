import { describe, expect, it } from "vitest";

import { resetRecentRoundsForTests } from "@/storage/recentRounds";

import { getPuzzleById, wortkastenLetterSetKey } from "./content";
import { createDailyWortkastenGame, createNextWortkastenGame, restoreWortkastenPuzzle } from "./daily";

describe("Wortkasten rounds", () => {
  it("creates a fresh round with a valid puzzle", () => {
    const game = createNextWortkastenGame();
    expect(game.puzzle.id).toBeTruthy();
    expect(game.state.status).toBe("playing");
    expect(game.state.chain).toEqual([]);
  });

  it("keeps the generated pool id as puzzle identity", () => {
    const game = createNextWortkastenGame();
    expect(getPuzzleById(game.puzzle.id)).toBeDefined();
  });

  it("never repeats the board that was just played", () => {
    resetRecentRoundsForTests();
    const first = createNextWortkastenGame();
    const second = createNextWortkastenGame(first.puzzle.id);
    expect(second.puzzle.id).not.toBe(first.puzzle.id);
  });

  it("avoids the letter sets of recent rounds, not only the exact board", () => {
    resetRecentRoundsForTests();
    const picks = Array.from({ length: 12 }, () => createNextWortkastenGame().puzzle);
    const sets = picks.map((puzzle) => wortkastenLetterSetKey(puzzle.sides));
    // Freshness history holds the last 10 sets: any pick must differ from the
    // 10 picks before it, and no two consecutive picks may share a set.
    for (let index = 0; index < sets.length; index += 1) {
      for (let back = 1; back <= 10 && index - back >= 0; back += 1) {
        expect(sets[index]).not.toBe(sets[index - back]);
      }
    }
    expect(new Set(picks.map((puzzle) => puzzle.id)).size).toBe(picks.length);
  });

  it("uses the Berlin date key for daily games", () => {
    const game = createDailyWortkastenGame(new Date("2025-03-05T12:00:00Z"));
    expect(game.dateKey).toBe("2025-03-05");
  });

  it("ignores unknown previous ids", () => {
    const game = createNextWortkastenGame("unknown");
    expect(game.puzzle.id).toBeTruthy();
  });

  it("round-trips through restore", () => {
    const game = createNextWortkastenGame();
    const restored = restoreWortkastenPuzzle(JSON.parse(JSON.stringify(game.puzzle)));
    expect(restored).not.toBeNull();
    expect(restored?.id).toBe(game.puzzle.id);
    expect(restored?.sides).toEqual(game.puzzle.sides);
    expect(restored?.solutionWords).toEqual(game.puzzle.solutionWords);
    expect(restored?.minimumMoves).toBe(game.puzzle.minimumMoves);
  });

  it("rejects malformed puzzle data", () => {
    expect(restoreWortkastenPuzzle(null)).toBeNull();
    expect(restoreWortkastenPuzzle({})).toBeNull();
    expect(restoreWortkastenPuzzle({ id: "x", sides: [["a"], ["b"], ["c"], ["d"]] })).toBeNull();
    expect(restoreWortkastenPuzzle({ id: "x", sides: [["a", "b", "c"], ["d", "e", "f"], ["g", "h", "i"], ["j", "k", "l"]], solutionWords: [], minimumMoves: "x", difficulty: "medium" })).toBeNull();
  });

  it("does not mutate generated puzzles", () => {
    resetRecentRoundsForTests();
    const game = createNextWortkastenGame();
    const before = getPuzzleById(game.puzzle.id);
    game.puzzle.solutionWords = ["hacken"];
    (game.puzzle.sides as unknown as string[][])[0] = ["x", "y", "z"];
    expect(getPuzzleById(game.puzzle.id)).toEqual(before);
  });
});
