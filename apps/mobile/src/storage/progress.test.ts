import { describe, expect, it } from "vitest";

import { isStartedProgress } from "./progress";

describe("isStartedProgress", () => {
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
