import { getBerlinDateKey } from "@/daily/date";

import { getScheduledDailyKniffDates } from "./schedule";

export const DAILY_KNIFFE_CALENDAR_PAST_DAYS = 13;
export const DAILY_KNIFFE_CALENDAR_FUTURE_DAYS = 14;

export type DailyKniffeCalendarState = "past" | "today" | "future";

export type DailyKniffeCalendarEntry = {
  dateKey: string;
  state: DailyKniffeCalendarState;
};

export function getDailyKniffeCalendarEntries(
  todayKey = getBerlinDateKey(),
  scheduledDates: readonly string[] = getScheduledDailyKniffDates(),
): DailyKniffeCalendarEntry[] {
  const dates = [...scheduledDates].sort();
  const todayIndex = dates.indexOf(todayKey);

  if (todayIndex === -1) return [];

  const firstIndex = Math.max(0, todayIndex - DAILY_KNIFFE_CALENDAR_PAST_DAYS);
  const lastIndex = Math.min(dates.length, firstIndex + DAILY_KNIFFE_CALENDAR_PAST_DAYS + DAILY_KNIFFE_CALENDAR_FUTURE_DAYS + 1);
  const compensatedFirstIndex = Math.max(0, lastIndex - DAILY_KNIFFE_CALENDAR_PAST_DAYS - DAILY_KNIFFE_CALENDAR_FUTURE_DAYS - 1);

  return dates
    .slice(compensatedFirstIndex, lastIndex)
    .map((dateKey) => ({
      dateKey,
      state: dateKey === todayKey ? "today" : dateKey < todayKey ? "past" : "future",
    }));
}
