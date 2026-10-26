import { describe, expect, it } from "vitest";

import { allowedGuesses, WORTLEITER_CONTENT_VERSION, WORTLEITER_WORD_LENGTH, wortleiterPuzzles } from "./content";
import { getWortleiterOptimalPath } from "./engine";
import { buildPatternBuckets, getWortleiterNeighbors } from "./generator";

function hammingDistance(a: string, b: string): number {
  const left = Array.from(a);
  const right = Array.from(b);
  return left.reduce((distance, char, index) => distance + (char === right[index] ? 0 : 1), 0);
}

function distancesFrom(start: string, buckets: Map<string, string[]>): Map<string, number> {
  const distances = new Map([[start, 0]]);
  const queue = [start];

  for (let index = 0; index < queue.length; index += 1) {
    const word = queue[index]!;
    const steps = distances.get(word)!;
    for (const neighbor of getWortleiterNeighbors(word, buckets)) {
      if (distances.has(neighbor)) continue;
      distances.set(neighbor, steps + 1);
      queue.push(neighbor);
    }
  }

  return distances;
}

describe("wortleiter content", () => {
  const allowed = new Set(allowedGuesses);
  const buckets = buildPatternBuckets(allowedGuesses);

  it("uses the full accepted dictionary, including pack words", () => {
    expect(allowedGuesses.every((word) => Array.from(word).length === WORTLEITER_WORD_LENGTH)).toBe(true);
    // Core guess and bio-pack word share one graph.
    expect(allowed.has("hash")).toBe(true);
    expect(allowed.has("alge")).toBe(true);
  });

  it("keeps every endpoint inside the accepted graph", () => {
    expect(wortleiterPuzzles.length).toBeGreaterThan(1000);
    for (const puzzle of wortleiterPuzzles) {
      expect(allowed.has(puzzle.startWord)).toBe(true);
      expect(allowed.has(puzzle.targetWord)).toBe(true);
      expect(puzzle.wordLength).toBe(WORTLEITER_WORD_LENGTH);
      expect(puzzle.version).toBe(WORTLEITER_CONTENT_VERSION);
    }
  });

  it("uses clearly different endpoints and a non-trivial distance", () => {
    for (const puzzle of wortleiterPuzzles) {
      expect(hammingDistance(puzzle.startWord, puzzle.targetWord)).toBeGreaterThanOrEqual(3);
      expect(puzzle.optimalSteps).toBeGreaterThanOrEqual(3);
      expect(puzzle.optimalSteps).toBeLessThanOrEqual(6);
    }
  });

  it("records the real shortest distance over the accepted graph", () => {
    const distancesByStart = new Map<string, Map<string, number>>();
    for (const puzzle of wortleiterPuzzles) {
      let distances = distancesByStart.get(puzzle.startWord);
      if (!distances) {
        distances = distancesFrom(puzzle.startWord, buckets);
        distancesByStart.set(puzzle.startWord, distances);
      }
      expect(distances.get(puzzle.targetWord)).toBe(puzzle.optimalSteps);
    }
  });

  it("ships no precomputed solutions", () => {
    for (const puzzle of wortleiterPuzzles) {
      expect("solution" in puzzle).toBe(false);
    }
  });

  it("computes a shortest optimal path at runtime", () => {
    for (let index = 0; index < wortleiterPuzzles.length; index += 500) {
      const puzzle = wortleiterPuzzles[index]!;
      const path = getWortleiterOptimalPath(puzzle);
      expect(path).not.toBeNull();
      expect(path).toHaveLength(puzzle.optimalSteps + 1);
    }
  });
});
