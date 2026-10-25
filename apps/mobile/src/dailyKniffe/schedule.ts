import { getBerlinDateKey } from "@/daily/date";
import { dailyKniffSchedule } from "./generatedSchedule";

export type ScheduledDailyGameId = "anagramm" | "formwort" | "galgenwort" | "wortcode" | "worttreffer";

export type ScheduledDailyPuzzle = {
  gameId: ScheduledDailyGameId;
  puzzleId: string;
  answer: string;
  wordLength: 5 | 6 | 7;
  difficulty: "easy" | "medium" | "hard";
  contentVersion: number;
};

export type ScheduledDailyKniff = {
  dateKey: string;
  puzzles: readonly [ScheduledDailyPuzzle, ScheduledDailyPuzzle, ScheduledDailyPuzzle];
  scheduleVersion: number;
};

export function getScheduledDailyKniff(dateKey = getBerlinDateKey()): ScheduledDailyKniff | null {
  return (dailyKniffSchedule as Record<string, ScheduledDailyKniff>)[dateKey] ?? null;
}

export function getScheduledDailyPuzzle(gameId: string, dateKey = getBerlinDateKey()): ScheduledDailyPuzzle | null {
  return getScheduledDailyKniff(dateKey)?.puzzles.find((puzzle) => puzzle.gameId === gameId) ?? null;
}

export function getScheduledDailyKniffDates(): readonly string[] {
  return Object.keys(dailyKniffSchedule).sort();
}

export function getPastScheduledDailyKniffDates(todayKey = getBerlinDateKey()): readonly string[] {
  return getScheduledDailyKniffDates().filter((dateKey) => dateKey < todayKey);
}
