import { describe, expect, it } from "vitest";

import { getScheduledDailyKniff, getScheduledDailyPuzzle, getScheduledDailyKniffDates } from "./schedule";
import { dailyKniffSchedule } from "./generatedSchedule";
import { generatedTargetWords as targets5 } from "@/games/between/generated/targetWords";
import { generatedTargetWords as targets6 } from "@/games/wortcode/generated/targetWords";
import { generatedTargetWords as targets7 } from "@/games/shared/generated/targetWords7";

describe("Daily Kniff schedule", () => {
  it("preserves the published schedule through 2026-11-21", async () => {
    const entries = Object.entries(dailyKniffSchedule)
      .filter(([date]) => date <= "2026-11-21")
      .sort(([a], [b]) => a.localeCompare(b));
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(entries)));
    const digest = Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
    expect(entries).toHaveLength(31);
    expect(digest).toBe("6b89cc063eb0407cb9a5b5b86f74c6b3c8f31abfefd31c8991832752958ef1c7");
  });
  it("has a stable, three-puzzle bundle for the launch day", () => {
    const bundle = getScheduledDailyKniff("2026-10-22");

    expect(bundle?.puzzles).toHaveLength(3);
    expect(bundle?.puzzles.map((puzzle) => puzzle.gameId)).toEqual(["worttreffer", "formwort", "wortcode"]);
    expect(new Set(bundle?.puzzles.map((puzzle) => puzzle.wordLength))).toEqual(new Set([5, 6, 7]));
  });

  it("keeps concrete puzzle payloads addressable by game and date", () => {
    const puzzle = getScheduledDailyPuzzle("worttreffer", "2026-10-22");

    expect(puzzle).toMatchObject({
      gameId: "worttreffer",
      puzzleId: "daily-v1:2026-10-22:worttreffer",
      wordLength: 5,
    });
    expect(puzzle?.answer).toMatch(/^[a-zäöüß]+$/u);
  });

  it("preserves the published v1 bundle and rotates v2 games from the next day", () => {
    expect(getScheduledDailyKniff("2026-10-25")?.puzzles.map((puzzle) => puzzle.gameId)).toEqual([
      "worttreffer",
      "formwort",
      "wortcode",
    ]);
    expect(getScheduledDailyKniff("2026-10-26")?.puzzles.map((puzzle) => puzzle.gameId)).toEqual([
      "wortcode",
      "galgenwort",
      "anagramm",
    ]);
  });

  it("covers three years of immutable dates", () => {
    const dates = getScheduledDailyKniffDates();

    expect(dates[0]).toBe("2026-10-22");
    expect(dates.at(-1)).toBe("2029-10-21");
    expect(dates).toHaveLength(1096);
  });

  it("uses reviewed target words for every date after the published cutoff", () => {
    const targets = { 5: new Set<string>(targets5), 6: new Set<string>(targets6), 7: new Set<string>(targets7) };
    for (const [date, bundle] of Object.entries(dailyKniffSchedule)) {
      if (date <= "2026-11-24") continue;
      for (const puzzle of bundle.puzzles) {
        expect(targets[puzzle.wordLength].has(puzzle.answer), `${date}: ${puzzle.answer}`).toBe(true);
      }
    }
  });

  it("keeps every bundle eligible, distinct, and difficulty-balanced", () => {
    for (const dateKey of getScheduledDailyKniffDates()) {
      const bundle = getScheduledDailyKniff(dateKey)!;
      expect(new Set(bundle.puzzles.map((puzzle) => puzzle.gameId))).toHaveLength(3);
      expect(bundle.puzzles.map((puzzle) => puzzle.gameId)).not.toContain("wortleiter");
      expect(bundle.puzzles.map((puzzle) => puzzle.gameId)).not.toContain("doppel");
      expect(new Set(bundle.puzzles.map((puzzle) => puzzle.difficulty))).toEqual(new Set(["easy", "medium", "hard"]));
      expect(bundle.puzzles.every((puzzle) => Array.from(puzzle.answer).length === puzzle.wordLength)).toBe(true);
    }
  });
});
