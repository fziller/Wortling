import { getBerlinDateKey } from "@/daily/date";

import { wortleiterPuzzles } from "./content";
import { createWortleiterState } from "./engine";
import { getRecentRoundIds, pickFreshRound } from "@/storage/recentRounds";

export function createDailyWortleiterGame(date = new Date()) {
  return createNextWortleiterGame(undefined, getBerlinDateKey(date));
}

export function createNextWortleiterGame(previousPuzzleId?: string, dateKey = "Freies Spiel") {
  const options = wortleiterPuzzles.filter((puzzle) => puzzle.id !== previousPuzzleId);
  const recent = getRecentRoundIds("wortleiter").slice(0, 4);
  const recentStarts = new Set(recent.map((id) => id.split("-")[1]));
  const recentTargets = new Set(recent.map((id) => id.split("-")[2]));
  const varied = options.filter((puzzle) => !recentStarts.has(puzzle.startWord) && !recentTargets.has(puzzle.targetWord));
  const candidates = varied.length ? varied : options;
  const puzzle = pickFreshRound("wortleiter", () => candidates[Math.floor(Math.random() * candidates.length)] ?? wortleiterPuzzles[0], (item) => item.id);

  return { dateKey, puzzle, state: createWortleiterState(puzzle) };
}
