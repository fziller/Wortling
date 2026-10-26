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
  const firstDateKey = shiftDateKey(todayKey, -DAILY_KNIFFE_CALENDAR_PAST_DAYS);
  const lastDateKey = shiftDateKey(todayKey, DAILY_KNIFFE_CALENDAR_FUTURE_DAYS);

  return scheduledDates
    .filter((dateKey) => dateKey >= firstDateKey && dateKey <= lastDateKey)
    .sort()
    .map((dateKey) => ({
      dateKey,
      state: dateKey === todayKey ? "today" : dateKey < todayKey ? "past" : "future",
    }));
}

function shiftDateKey(dateKey: string, days: number): string {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
