import { pickFreshRound as pickRecentRound } from "@/storage/recentRounds";

import type { WortkastenPuzzle } from "./types";
import { generatedWortkastenAllowedWords, generatedWortkastenHintWordRanges } from "./generated/allowedWords";
import { generatedWortkastenPuzzles } from "./generated/puzzles";

export const WORTKASTEN_CONTENT_VERSION = 5;

// Build-time filtered from the complete 4–12-letter dictionary. It contains
// every dictionary word that fits at least one shipped board, avoiding a 5 MB
// runtime import and expensive Set/sort work when opening the game.
export const wortkastenAllowedWords = generatedWortkastenAllowedWords;
export const wortkastenHintWordRanges = generatedWortkastenHintWordRanges;

export function getPuzzleById(id: string): WortkastenPuzzle | undefined {
  return generatedWortkastenPuzzles.find((p) => p.id === id) as WortkastenPuzzle | undefined;
}

// A board's identity is its 12-letter set: 25 boards can share one set with
// different side layouts, which players perceive as "the same board again".
// Freshness therefore forbids the letter sets of the last rounds, not just
// the exact board ids.
export function wortkastenLetterSetKey(sides: readonly (readonly string[])[]): string {
  return sides.flat().sort().join("");
}

export function pickFreshWortkastenPuzzle(previousPuzzleId?: string, easy = false): WortkastenPuzzle {
  const options = generatedWortkastenPuzzles.filter((puzzle) => puzzle.id !== previousPuzzleId && (!easy || puzzle.difficulty === "easy")) as unknown as WortkastenPuzzle[];
  const puzzle = pickRecentRound("wortkasten:letter-sets", () => options[Math.floor(Math.random() * options.length)] ?? options[0], (item) => wortkastenLetterSetKey(item.sides));
  if (!puzzle) throw new Error("No Wortkasten puzzles available.");
  return puzzle;
}
