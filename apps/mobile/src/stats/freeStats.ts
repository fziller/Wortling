import { getBerlinDateKey } from "@/daily/date";
import { generateDailyKniffe } from "@/dailyKniffe";
import { applyDailyStreakMigration, migrateLegacyDailyStreak } from "@/dailyKniffe/streakMigration";
import { games } from "@/games/registry";

import { computeLifetimeStats, computePersonalRecords, type LifetimeStats, type PersonalRecords } from "./engine/lifetime";
import { computeStreaks, type StreakSummary } from "./engine/streaks";
import { summarizeWinDays } from "./engine/winDays";
import { computeWordStats, type WordStats } from "./engine/words";
import { computeAnagrammStats, type AnagrammStats } from "./engine/anagramm";
import { computeSilbenmixStats, type SilbenmixStats } from "./engine/silbenmix";
import { computeWortkastenStats, type WortkastenStats } from "./engine/wortkasten";
import { computeKreuzwortStats } from "./engine/kreuzwort";
import { getAllSessions, getGameEventData, getGameGuessData, getRecentSessions, getValidWordGuesses } from "./repository";
import type { GameSessionRow } from "./types";
import { computePersonalBests, type PersonalBestSummary } from "./personalBest";
import { achievementSessions, type AchievementGame } from "./achievements";

export type FreeStats = {
  activityStreak: StreakSummary;
  winDayStreak: StreakSummary;
  lifetime: LifetimeStats;
  words: WordStats;
  records: PersonalRecords;
  personalBests: PersonalBestSummary[];
  achievements: AchievementGame[];
  anagramm: AnagrammStats;
  silbenmix: SilbenmixStats;
  wortkasten: WortkastenStats;
  kreuzwort: ReturnType<typeof computeKreuzwortStats>;
  wortsuche: ReturnType<typeof computeKreuzwortStats>;
  recent: GameSessionRow[];
};

export async function loadFreeStats(todayKey = getBerlinDateKey()): Promise<FreeStats> {
  const [sessions, guesses, silbenmixGuesses, wabenwortGuesses, wortkastenEvents, wortleiterEvents, galgenwortEvents, recent, migration] = await Promise.all([getAllSessions(), getValidWordGuesses(), getGameGuessData("silbenmix"), getGameGuessData("wabenwort"), getGameEventData("wortkasten"), getGameEventData("wortleiter"), getGameEventData("galgenwort"), getRecentSessions(5), migrateLegacyDailyStreak(todayKey)]);
  const exactDailyStreak = summarizeWinDays(sessions.filter((session) => session.roundScope === "daily"), todayKey, resolveDailyGameIds);

  return {
    activityStreak: computeStreaks(sessions.map((session) => session.playDate), todayKey),
    winDayStreak: applyDailyStreakMigration(exactDailyStreak, migration, todayKey),
    lifetime: computeLifetimeStats(sessions),
    words: computeWordStats(guesses),
    records: computePersonalRecords(sessions),
    personalBests: computePersonalBests(sessions, galgenwortEvents),
    achievements: (["wortleiter", "wortkasten", "wabenwort", "silbenmix"] as const).filter((game) => achievementSessions(game, sessions, game === "wortleiter" ? wortleiterEvents : wortkastenEvents, game === "wabenwort" ? wabenwortGuesses : game === "silbenmix" ? silbenmixGuesses : []).length > 0),
    anagramm: computeAnagrammStats(sessions),
    silbenmix: computeSilbenmixStats(sessions, silbenmixGuesses),
    wortkasten: computeWortkastenStats(sessions, wortkastenEvents),
    kreuzwort: computeKreuzwortStats(sessions),
    wortsuche: computeKreuzwortStats(sessions, "wortsuche"),
    recent,
  };
}

export async function loadCurrentWinDayStreak(todayKey = getBerlinDateKey()): Promise<StreakSummary & { todayIsWinDay: boolean }> {
  const [sessions, migration] = await Promise.all([getAllSessions(), migrateLegacyDailyStreak(todayKey)]);

  return applyDailyStreakMigration(
    summarizeWinDays(sessions.filter((session) => session.roundScope === "daily"), todayKey, resolveDailyGameIds),
    migration,
    todayKey,
  );
}

function resolveDailyGameIds(dateKey: string) {
  return generateDailyKniffe({ dateKey, games }).map((kniff) => ({ gameId: kniff.gameId, id: kniff.id }));
}
