import { describe, expect, it } from "vitest";

import { computeWortkastenStats } from "./wortkasten";

const session = (id: string, outcome: "won" | "revealed", hintCount = 0) => ({ id, gameId: "wortkasten", outcome, hintCount }) as never;

describe("computeWortkastenStats", () => {
  it("derives move, optimality and reveal metrics from local round events", () => {
    const stats = computeWortkastenStats(
      [session("win", "won", 1), session("reveal", "revealed")],
      [
        { sessionId: "win", type: "round_finished", timestamp: "2026-10-28T00:00:00Z", metadata: { moves: 4, minimumMoves: 3, finalCoverage: 12 } },
        { sessionId: "reveal", type: "round_finished", timestamp: "2026-10-28T00:00:00Z", metadata: { moves: 1, minimumMoves: 3, finalCoverage: 4 } },
      ],
    );

    expect(stats).toMatchObject({ rounds: 2, solvedRate: 0.5, averageMovesOnWin: 4, averageOverOptimal: 1, averageRevealCoverage: 4, averageHints: 0.5 });
  });
});
