import { describe, expect, it } from "vitest";
import { achievementSessions, isFirstAchievement } from "./achievements";
import type { GameSessionRow } from "./types";
import type { GameEventDataRow, GameGuessDataRow } from "./repository";

const session = (id: string, gameId: string, patch: Partial<GameSessionRow> = {}): GameSessionRow => ({ id, gameId, gameVersion: 1, playDate: "2026-11-10", roundScope: "free", puzzleId: id, startedAt: `2026-11-10T10:00:0${id}Z`, completedAt: `2026-11-10T10:01:0${id}Z`, outcome: "won", wordLength: 4, difficulty: null, attemptCount: 3, hintCount: 0, invalidGuessCount: 0, duplicateGuessCount: 0, activeDurationMs: 1, continuedAfterLoss: false, solvedAfterLoss: false, officialLossAttemptCount: null, postLossCompletion: null, createdAt: "", updatedAt: "", schemaVersion: 3, ...patch });
const event = (id: string, metadata: Record<string, unknown>): GameEventDataRow => ({ sessionId: id, type: "round_finished", timestamp: "", metadata });
const guess = (sessionId: string, gameData: Record<string, unknown>): GameGuessDataRow => ({ sessionId, sequence: 1, submittedAt: "", valid: true, duplicate: false, elapsedMs: null, gameData });

describe("achievements", () => {
  it("requires a regular hint-free win and proof of the optimum", () => {
    const rounds = [session("1", "wortkasten"), session("2", "wortkasten", { hintCount: 1 }), session("3", "wortkasten"), session("4", "wortkasten")];
    const events = [event("1", { moves: 2, minimumMoves: 2, revealed: false }), event("2", { moves: 2, minimumMoves: 2, revealed: false }), event("3", { moves: 3, minimumMoves: 2, revealed: false })];
    expect(achievementSessions("wortkasten", rounds, events).map((row) => row.id)).toEqual(["1"]);
  });

  it("does not invent an optimal route for historical sessions", () => {
    const rows = [session("1", "wortleiter"), session("2", "wortleiter")];
    const unlocked = achievementSessions("wortleiter", rows, [event("2", { moves: 3, minimumMoves: 3 })]);
    expect(unlocked.map((row) => row.id)).toEqual(["2"]);
    expect(isFirstAchievement("2", unlocked)).toBe(true);
    expect(isFirstAchievement("1", unlocked)).toBe(false);
  });

  it("requires a hint-free gold win after a pangram", () => {
    const rows = [session("1", "wabenwort"), session("2", "wabenwort", { hintCount: 1 }), session("3", "wabenwort", { outcome: "revealed" }), session("4", "wabenwort")];
    const guesses = [guess("1", { isPangram: true }), guess("2", { isPangram: true }), guess("3", { isPangram: true }), guess("4", {})];
    expect(achievementSessions("wabenwort", rows, [], guesses).map((row) => row.id)).toEqual(["1"]);
  });

  it("requires a recorded five-word round without hints", () => {
    const rows = [session("1", "silbenmix"), session("2", "silbenmix", { hintCount: 1 }), session("3", "silbenmix")];
    expect(achievementSessions("silbenmix", rows, [], [guess("1", { targetWords: 5 }), guess("2", { targetWords: 5 }), guess("3", { targetWords: 4 })]).map((row) => row.id)).toEqual(["1"]);
  });
});
