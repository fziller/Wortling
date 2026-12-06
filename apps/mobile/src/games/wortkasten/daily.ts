import { getBerlinDateKey } from "@/daily/date";

import { WORTKASTEN_CONTENT_VERSION, pickFreshWortkastenPuzzle } from "./content";
import { createWortkastenState } from "./engine";
import type { WortkastenPuzzle } from "./types";

// Keep the generated pool id intact: it is the identity used for freshness
// filtering, stats puzzle ids, and restore validation. Round identity comes
// from the surrounding game state, not from the puzzle id.
function createPuzzle(item: WortkastenPuzzle): WortkastenPuzzle {
  return { ...item, version: WORTKASTEN_CONTENT_VERSION, sides: item.sides.map((side) => [...side]) as unknown as WortkastenPuzzle["sides"], solutionWords: [...item.solutionWords] };
}

export function createNextWortkastenGame(previousPuzzleId?: string, dateKey = "Freies Spiel", easy = false) {
  const puzzle = createPuzzle(pickFreshWortkastenPuzzle(previousPuzzleId, easy));
  return { dateKey, puzzle, state: createWortkastenState(puzzle) };
}

export function createDailyWortkastenGame(date = new Date()) {
  return createNextWortkastenGame(undefined, getBerlinDateKey(date));
}

export function restoreWortkastenPuzzle(value: unknown): WortkastenPuzzle | null {
  const puzzle = value as Partial<WortkastenPuzzle> | null;
  if (!puzzle || !Array.isArray(puzzle.sides) || puzzle.sides.length !== 4 || !Array.isArray(puzzle.solutionWords)) return null;
  if (!puzzle.sides.every((side) => Array.isArray(side) && side.length === 3)) return null;
  if (typeof puzzle.minimumMoves !== "number" || !["easy", "medium", "hard"].includes(puzzle.difficulty ?? "")) return null;
  return { ...puzzle, id: typeof puzzle.id === "string" ? puzzle.id : `wortkasten-restored-${Date.now()}`, version: typeof puzzle.version === "number" ? puzzle.version : WORTKASTEN_CONTENT_VERSION } as WortkastenPuzzle;
}
