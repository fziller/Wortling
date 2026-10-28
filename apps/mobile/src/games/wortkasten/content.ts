import { pickFreshRound as pickRecentRound } from "@/storage/recentRounds";
import { getAllAllowedGuesses } from "@/games/packs/allowed";
import { generatedAllowedGuesses as allowed8 } from "@/games/wabenwort/generated/8/allowedGuesses";
import { generatedAllowedGuesses as allowed9 } from "@/games/wabenwort/generated/9/allowedGuesses";
import { generatedAllowedGuesses as allowed10 } from "@/games/wabenwort/generated/10/allowedGuesses";
import { generatedAllowedGuesses as allowed11 } from "@/games/wabenwort/generated/11/allowedGuesses";
import { generatedAllowedGuesses as allowed12 } from "@/games/wabenwort/generated/12/allowedGuesses";

import type { WortkastenPuzzle } from "./types";
import { generatedWortkastenPuzzles } from "./generated/puzzles";

export const WORTKASTEN_CONTENT_VERSION = 1;

// Board data must never be a hidden acceptance whitelist. Every generated core
// word with four to twelve letters remains playable when its letters fit.
export const wortkastenAllowedWords = [...new Set([
  ...[4, 5, 6, 7].flatMap((length) => getAllAllowedGuesses(length)),
  ...(allowed8 as readonly string[]),
  ...(allowed9 as readonly string[]),
  ...(allowed10 as readonly string[]),
  ...(allowed11 as readonly string[]),
  ...(allowed12 as readonly string[]),
])].sort((left, right) => left.localeCompare(right, "de"));
export const wortkastenAllowedWordSet = new Set(wortkastenAllowedWords);

export function getPuzzleById(id: string): WortkastenPuzzle | undefined {
  return generatedWortkastenPuzzles.find((p) => p.id === id) as WortkastenPuzzle | undefined;
}

export function pickFreshWortkastenPuzzle(previousPuzzleId?: string): WortkastenPuzzle {
  const options = generatedWortkastenPuzzles.filter((puzzle) => puzzle.id !== previousPuzzleId) as unknown as WortkastenPuzzle[];
  const puzzle = pickRecentRound("wortkasten", () => options[Math.floor(Math.random() * options.length)] ?? options[0], (item) => item.id);
  if (!puzzle) throw new Error("No Wortkasten puzzles available.");
  return puzzle;
}
