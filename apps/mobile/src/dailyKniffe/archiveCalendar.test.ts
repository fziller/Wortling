import { describe, expect, it } from "vitest";

import { getDailyKniffeCalendarEntries } from "./archiveCalendar";

describe("Daily Kniff archive calendar", () => {
  it("returns a four-week chronological slice with recent past, today, and future days", () => {
    const entries = getDailyKniffeCalendarEntries("2026-11-10", dateRange("2026-10-20", "2026-11-30"));

    expect(entries).toHaveLength(28);
    expect(entries[0]?.dateKey).toBe("2026-10-28");
    expect(entries.at(-1)?.dateKey).toBe("2026-11-24");
    expect(entries.filter((entry) => entry.state === "past")).toHaveLength(13);
    expect(entries.filter((entry) => entry.state === "today")).toEqual([{ dateKey: "2026-11-10", state: "today" }]);
    expect(entries.filter((entry) => entry.state === "future")).toHaveLength(14);
    expect(entries.map((entry) => entry.dateKey)).toEqual([...entries.map((entry) => entry.dateKey)].sort());
  });

  it("only includes future days that exist in the static schedule", () => {
    const entries = getDailyKniffeCalendarEntries("2026-11-10", [
      "2026-11-08",
      "2026-11-10",
      "2026-11-12",
      "2026-12-20",
    ]);

    expect(entries).toEqual([
      { dateKey: "2026-11-08", state: "past" },
      { dateKey: "2026-11-10", state: "today" },
      { dateKey: "2026-11-12", state: "future" },
    ]);
  });

  it("clamps the window at the edges of the available schedule", () => {
    const entries = getDailyKniffeCalendarEntries("2026-10-26", dateRange("2026-10-22", "2026-10-31"));

    expect(entries).toEqual([
      { dateKey: "2026-10-22", state: "past" },
      { dateKey: "2026-10-23", state: "past" },
      { dateKey: "2026-10-24", state: "past" },
      { dateKey: "2026-10-25", state: "past" },
      { dateKey: "2026-10-26", state: "today" },
      { dateKey: "2026-10-27", state: "future" },
      { dateKey: "2026-10-28", state: "future" },
      { dateKey: "2026-10-29", state: "future" },
      { dateKey: "2026-10-30", state: "future" },
      { dateKey: "2026-10-31", state: "future" },
    ]);
  });
});

function dateRange(firstDateKey: string, lastDateKey: string): string[] {
  const dates: string[] = [];
  const date = new Date(`${firstDateKey}T12:00:00Z`);
  const last = new Date(`${lastDateKey}T12:00:00Z`);

  while (date <= last) {
    dates.push(date.toISOString().slice(0, 10));
    date.setUTCDate(date.getUTCDate() + 1);
  }

  return dates;
}
