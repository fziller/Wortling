import { getBerlinDateKey } from "@/daily/date";

import { WORTKASTEN_CONTENT_VERSION, pickFreshWortkastenPuzzle } from "./content";
import { createWortkastenState } from "./engine";
import type { WortkastenPuzzle } from "./types";

function createPuzzle(item: WortkastenPuzzle, id: string): WortkastenPuzzle {
  return { ...item, id, version: WORTKASTEN_CONTENT_VERSION, sides: item.sides.map((side) => [...side]) as unknown as WortkastenPuzzle["sides"], allowedWords: [...item.allowedWords], solutionWords: [...item.solutionWords] };
}

export function createNextWortkastenGame(previousPuzzleId?: string, dateKey = "Freies Spiel") {
  const item = pickFreshWortkastenPuzzle(previousPuzzleId);
  const puzzle = createPuzzle(item, `wortkasten-next-${Date.now()}`);
  return { dateKey, puzzle, state: createWortkastenState(puzzle) };
}

export function createDailyWortkastenGame(date = new Date()) {
  return createNextWortkastenGame(undefined, getBerlinDateKey(date));
}

export function restoreWortkastenPuzzle(value: unknown): WortkastenPuzzle | null {
  const puzzle = value as Partial<WortkastenPuzzle> | null;
  if (!puzzle || !Array.isArray(puzzle.sides) || puzzle.sides.length !== 4 || !Array.isArray(puzzle.allowedWords) || !Array.isArray(puzzle.solutionWords)) return null;
  if (!puzzle.sides.every((side) => Array.isArray(side) && side.length === 3)) return null;
  if (typeof puzzle.minimumMoves !== "number" || !["easy", "medium", "hard"].includes(puzzle.difficulty ?? "")) return null;
  return { ...puzzle, id: typeof puzzle.id === "string" ? puzzle.id : `wortkasten-restored-${Date.now()}`, version: typeof puzzle.version === "number" ? puzzle.version : WORTKASTEN_CONTENT_VERSION } as WortkastenPuzzle;
}
