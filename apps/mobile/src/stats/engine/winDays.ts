import type { GameOutcome } from "../types";

import { computeStreaks, type StreakSummary } from "./streaks";

// A day counts as fully solved when every daily-kniff game assigned to that
// date has at least one won session on that date.
export function computeWinDays(
  wonPuzzleIdsByDate: ReadonlyMap<string, ReadonlySet<string>>,
  resolveDailyPuzzles: (dateKey: string) => Iterable<string | { gameId: string; id: string }>,
): string[] {
  const winDays: string[] = [];

  for (const [dateKey, wonPuzzleIds] of wonPuzzleIdsByDate) {
    const isComplete = [...resolveDailyPuzzles(dateKey)].every((puzzle) => {
      const key = typeof puzzle === "string" ? puzzle : `${puzzle.gameId}:${puzzle.id}`;
      return wonPuzzleIds.has(key);
    });

    if (isComplete) winDays.push(dateKey);
  }

  return winDays.sort();
}

export function summarizeWinDays(
  sessions: readonly { playDate: string; gameId: string; puzzleId?: string | null; outcome: GameOutcome | null }[],
  todayKey: string,
  resolveDailyPuzzles: (dateKey: string) => Iterable<string | { gameId: string; id: string }>,
): StreakSummary & { todayIsWinDay: boolean } {
  const wonPuzzleIdsByDate = new Map<string, Set<string>>();

  for (const session of sessions) {
    if (session.outcome !== "won") continue;

    const puzzleIds = wonPuzzleIdsByDate.get(session.playDate) ?? new Set<string>();
    puzzleIds.add(session.puzzleId ? `${session.gameId}:${session.puzzleId}` : session.gameId);
    wonPuzzleIdsByDate.set(session.playDate, puzzleIds);
  }

  const winDays = computeWinDays(wonPuzzleIdsByDate, resolveDailyPuzzles);

  return {
    ...computeStreaks(winDays, todayKey),
    todayIsWinDay: winDays.includes(todayKey),
  };
}
