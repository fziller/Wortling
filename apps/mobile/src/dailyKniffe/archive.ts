import { getBerlinDateKey } from "@/daily/date";
import { loadProgressForGames } from "@/storage/progress";

import { isDailyKniffCompleted } from "./index";
import { getPastScheduledDailyKniffDates, getScheduledDailyKniff } from "./schedule";

export const DAILY_KNIFFE_ARCHIVE_LOOKBACK_DAYS = 90;

export async function hasUnfinishedArchivedDailyKniffe(todayKey = getBerlinDateKey()): Promise<boolean> {
  const dates = getPastScheduledDailyKniffDates(todayKey).slice(-DAILY_KNIFFE_ARCHIVE_LOOKBACK_DAYS);

  for (const dateKey of dates) {
    const bundle = getScheduledDailyKniff(dateKey);
    if (!bundle) continue;
    const progress = await loadProgressForGames(bundle.puzzles.map((puzzle) => puzzle.gameId), dateKey, "daily");
    if (bundle.puzzles.some((puzzle) => !isDailyKniffCompleted(progress[puzzle.gameId]))) return true;
  }

  return false;
}
