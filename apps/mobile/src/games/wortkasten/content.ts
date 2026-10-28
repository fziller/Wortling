import { pickFreshRound as pickRecentRound } from "@/storage/recentRounds";

import type { WortkastenPuzzle } from "./types";
import { generatedWortkastenPuzzles } from "./generated/puzzles";

export const WORTKASTEN_CONTENT_VERSION = 1;

export function getPuzzleById(id: string): WortkastenPuzzle | undefined {
  return generatedWortkastenPuzzles.find((p) => p.id === id) as WortkastenPuzzle | undefined;
}

export function pickFreshWortkastenPuzzle(previousPuzzleId?: string): WortkastenPuzzle {
  const options = generatedWortkastenPuzzles.filter((puzzle) => puzzle.id !== previousPuzzleId) as unknown as WortkastenPuzzle[];
  const puzzle = pickRecentRound("wortkasten", () => options[Math.floor(Math.random() * options.length)] ?? options[0], (item) => item.id);
  if (!puzzle) throw new Error("No Wortkasten puzzles available.");
  return puzzle;
}
