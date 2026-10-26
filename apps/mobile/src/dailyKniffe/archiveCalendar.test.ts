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

  it("uses only dates that exist in the static schedule", () => {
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
      { dateKey: "2026-12-20", state: "future" },
    ]);
  });

  it("compensates unavailable past schedule dates with upcoming preview days", () => {
    const entries = getDailyKniffeCalendarEntries("2026-10-26", dateRange("2026-10-22", "2026-11-30"));

    expect(entries).toHaveLength(28);
    expect(entries[0]).toEqual({ dateKey: "2026-10-22", state: "past" });
    expect(entries.at(-1)).toEqual({ dateKey: "2026-11-18", state: "future" });
    expect(entries.filter((entry) => entry.state === "past")).toHaveLength(4);
    expect(entries.filter((entry) => entry.state === "today")).toEqual([{ dateKey: "2026-10-26", state: "today" }]);
    expect(entries.filter((entry) => entry.state === "future")).toHaveLength(23);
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
