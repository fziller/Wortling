import { describe, expect, it } from "vitest";

import { computePersonalBests, findPersonalBest } from "./personalBest";
import type { GameSessionRow } from "./types";

function session(id: string, patch: Partial<GameSessionRow> = {}): GameSessionRow {
  return { id, gameId: "worttreffer", gameVersion: 1, playDate: "2026-10-01", roundScope: "free", puzzleId: `worttreffer-next-${id}`, startedAt: `2026-10-01T10:00:0${id}.000Z`, completedAt: `2026-10-01T10:01:0${id}.000Z`, outcome: "won", wordLength: 5, difficulty: null, attemptCount: 4, hintCount: 0, invalidGuessCount: 0, duplicateGuessCount: 0, activeDurationMs: 1000, continuedAfterLoss: false, solvedAfterLoss: false, officialLossAttemptCount: null, postLossCompletion: null, createdAt: "", updatedAt: "", schemaVersion: 3, ...patch };
}

describe("personal best", () => {
  it("compares earlier eligible wins of the same game and length", () => {
    const rows = [session("1"), session("2", { attemptCount: 3 }), session("3", { attemptCount: 1, wordLength: 6 })];
    expect(findPersonalBest(rows, "2")).toEqual({ gameId: "worttreffer", wordLength: 5, value: 3, previous: 4 });
    expect(findPersonalBest(rows, "1")).toBeNull();
    expect(findPersonalBest(rows, "3")).toBeNull();
    expect(findPersonalBest([rows[0], session("2")], "2")).toBeNull();
  });

  it("excludes hints, losses, old ambiguous rows and continuation after loss", () => {
    const base = session("1");
    for (const patch of [{ hintCount: 1 }, { outcome: "lost" as const }, { continuedAfterLoss: true }, { schemaVersion: 2 }]) {
      expect(findPersonalBest([base, session("2", { attemptCount: 1, ...patch })], "2")).toBeNull();
      expect(findPersonalBest([session("1", patch), session("2", { attemptCount: 1 })], "2")).toBeNull();
    }
  });

  it("excludes daily retries across daily and archive scopes from both sides", () => {
    const lost = session("1", { roundScope: "daily", puzzleId: "scheduled", outcome: "lost" });
    const retry = session("2", { roundScope: "daily_archive", puzzleId: "scheduled", attemptCount: 1 });
    const later = session("3", { attemptCount: 2 });
    expect(findPersonalBest([lost, retry, later], "2")).toBeNull();
    expect(findPersonalBest([lost, retry, later], "3")).toBeNull();
    expect(computePersonalBests([lost, retry, later])).toEqual([{ gameId: "worttreffer", wordLength: 5, value: 2 }]);
  });

  it("counts anagram wrong attempts and allows a first daily win", () => {
    const first = session("1", { gameId: "anagramm", puzzleId: "anagramm-next-1", attemptCount: 4 });
    const daily = session("2", { gameId: "anagramm", roundScope: "daily", puzzleId: "scheduled", attemptCount: 2 });
    expect(findPersonalBest([first, daily], "2")).toMatchObject({ value: 1, previous: 3 });
  });

  it.each(["formwort", "wortcode", "wortschmelze"])("tracks %s wins separately by word length", (gameId) => {
    const first = session("1", { gameId, puzzleId: `${gameId}-next-1` });
    const next = session("2", { gameId, puzzleId: `${gameId}-next-2`, attemptCount: 2 });
    expect(findPersonalBest([first, next], "2")).toMatchObject({ gameId, value: 2, previous: 4 });
    expect(computePersonalBests([first, next])).toMatchObject([{ gameId, value: 2 }]);
  });

  it("accepts Dazwischen's word-based free puzzle IDs", () => {
    const first = session("1", { gameId: "between", puzzleId: "between-alter" });
    const next = session("2", { gameId: "between", puzzleId: "between-boden", attemptCount: 2 });
    expect(findPersonalBest([first, next], "2")).toMatchObject({ gameId: "between", value: 2, previous: 4 });
  });

  it("uses only recorded Galgenwort error counts and lengths", () => {
    const old = session("1", { gameId: "galgenwort", puzzleId: "galgenwort-1", wordLength: null });
    const current = session("2", { gameId: "galgenwort", puzzleId: "galgenwort-2", wordLength: null });
    const events = [
      { sessionId: "1", type: "round_finished", timestamp: "", metadata: { wordLength: 5, wrongLetters: 3 } },
      { sessionId: "2", type: "round_finished", timestamp: "", metadata: { wordLength: 5, wrongLetters: 0 } },
    ];
    expect(findPersonalBest([old, current], "2", events)).toMatchObject({ gameId: "galgenwort", wordLength: 5, value: 0, previous: 3 });
    expect(findPersonalBest([old, current], "2", events.slice(1))).toBeNull();
    expect(computePersonalBests([old, current], events)).toMatchObject([{ gameId: "galgenwort", value: 0 }]);
  });

  it("summarizes the same eligible wins by game and word length, including the first win", () => {
    const rows = [session("1"), session("2", { attemptCount: 2 }), session("3", { wordLength: 6, attemptCount: 3 }), session("4", { attemptCount: 1, hintCount: 1 }), session("5", { gameId: "anagramm", puzzleId: "anagramm-next-5", attemptCount: 1 })];
    expect(computePersonalBests(rows)).toEqual([
      { gameId: "anagramm", wordLength: 5, value: 0 },
      { gameId: "worttreffer", wordLength: 5, value: 2 },
      { gameId: "worttreffer", wordLength: 6, value: 3 },
    ]);
  });

  it("uses existing history without changing any session", () => {
    const history = Array.from({ length: 200 }, (_, index) => session(String(index), { completedAt: `2026-09-${String(1 + index % 28).padStart(2, "0")}T10:00:00.000Z`, attemptCount: 4 }));
    const current = session("current", { completedAt: "2026-10-01T10:01:00.000Z", attemptCount: 3 });
    const before = JSON.stringify(history);
    expect(findPersonalBest([...history, current], current.id)).toMatchObject({ value: 3, previous: 4 });
    expect(JSON.stringify(history)).toBe(before);
  });
});
