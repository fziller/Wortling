import { describe, expect, it } from "vitest";

import { isDailyKniffCompleted } from "@/dailyKniffe";
import { isRestorableRound, isStartedProgress, resolveOfficialOutcome } from "./progress";

describe("isStartedProgress", () => {
  it("restores Anagramm tiles and hints before the first guess, including tile zero", () => {
    const progress = { gameId: "anagramm", dateKey: "2026-10-28", puzzleId: "board", puzzleVersion: 1, status: "playing" as const, puzzle: { id: "board" } };
    expect(isStartedProgress({ ...progress, state: { placedTileIndices: [null, 0], fixedIndices: [] } })).toBe(true);
    expect(isStartedProgress({ ...progress, state: { placedTileIndices: [null, null], fixedIndices: [0] } })).toBe(true);
    expect(isStartedProgress({ ...progress, state: { placedTileIndices: [null, null], fixedIndices: [] } })).toBe(false);
  });

  it("restores an in-progress Wortkasten word chain", () => {
    expect(isStartedProgress({
      gameId: "wortkasten",
      dateKey: "2026-10-28",
      puzzleId: "board",
      puzzleVersion: 1,
      status: "playing",
      puzzle: { id: "board" },
      state: { chain: ["bach"] },
    })).toBe(true);
  });

  it("restores a typed draft before the first accepted word", () => {
    expect(isStartedProgress({
      gameId: "wortkasten",
      dateKey: "2026-10-28",
      puzzleId: "board",
      puzzleVersion: 1,
      status: "playing",
      puzzle: { id: "board" },
      draft: "bach",
      state: { chain: [] },
    })).toBe(true);
  });
});

describe("isRestorableRound", () => {
  const progress = {
    gameId: "galgenwort", dateKey: "2026-10-31", puzzleId: "daily", puzzleVersion: 1,
    status: "playing" as const, puzzle: { id: "daily" },
    state: { puzzleId: "daily", guessedLetters: ["a"] },
    officialOutcome: "lost" as const, continuedAfterLoss: true,
  };

  it("restores an unfinished continuation only for the same puzzle", () => {
    expect(isRestorableRound(progress, "daily")).toBe(true);
    expect(isRestorableRound(progress, "other")).toBe(false);
    expect(isRestorableRound(progress, undefined)).toBe(false);
  });

  it("starts a fresh round after a completed continuation, including legacy records", () => {
    expect(isRestorableRound({ ...progress, status: "won", solvedAfterLoss: true }, "daily")).toBe(false);
    expect(isRestorableRound({ ...progress, status: "won", postLossCompletion: "solved" }, "daily")).toBe(false);
  });

  it("counts a clean win in a new round but not the earlier continuation", () => {
    const previous = { ...progress, status: "won" as const, solvedAfterLoss: true };
    expect(isDailyKniffCompleted(previous)).toBe(false);
    const restored = isRestorableRound(previous, "daily");
    const continuedAfterLoss = restored && previous.continuedAfterLoss;
    const officialOutcome = resolveOfficialOutcome(undefined, "won", continuedAfterLoss);
    expect(isDailyKniffCompleted({ ...previous, officialOutcome, continuedAfterLoss, solvedAfterLoss: false })).toBe(true);
  });
});
