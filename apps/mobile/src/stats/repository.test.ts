import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ getAllAsync: vi.fn() }));

vi.mock("./db", () => ({ initStats: vi.fn(async () => db) }));

import { getGameGuessData } from "./repository";

describe("stats repository game data", () => {
  beforeEach(() => vi.clearAllMocks());

  it("reads parsed game data in deterministic session and guess order", async () => {
    db.getAllAsync.mockResolvedValue([
      {
        sessionId: "session-1",
        sequence: 1,
        submittedAt: "2026-10-26T10:00:01.000Z",
        valid: 1,
        duplicate: 0,
        elapsedMs: 1_200,
        gameData: '{"targetWords":3,"syllableCount":9}',
      },
      {
        sessionId: "session-1",
        sequence: 2,
        submittedAt: "2026-10-26T10:00:02.000Z",
        valid: 0,
        duplicate: 1,
        elapsedMs: null,
        gameData: '{"rule":"duplicate"}',
      },
    ]);

    const rows = await getGameGuessData("silbenmix");

    expect(db.getAllAsync).toHaveBeenCalledWith(
      expect.stringContaining(
        "ORDER BY game_sessions.play_date ASC, game_sessions.started_at ASC, guesses.sequence ASC, guesses.id ASC",
      ),
      ["silbenmix"],
    );
    expect(db.getAllAsync.mock.calls[0]?.[0]).toContain("game_sessions.game_id = ?");
    expect(db.getAllAsync.mock.calls[0]?.[0]).toContain("guesses.game_data IS NOT NULL");
    expect(rows).toEqual([
      {
        sessionId: "session-1",
        sequence: 1,
        submittedAt: "2026-10-26T10:00:01.000Z",
        valid: true,
        duplicate: false,
        elapsedMs: 1_200,
        gameData: { targetWords: 3, syllableCount: 9 },
      },
      {
        sessionId: "session-1",
        sequence: 2,
        submittedAt: "2026-10-26T10:00:02.000Z",
        valid: false,
        duplicate: true,
        elapsedMs: null,
        gameData: { rule: "duplicate" },
      },
    ]);
  });

  it("skips missing or malformed metadata from older rows", async () => {
    db.getAllAsync.mockResolvedValue([
      { sessionId: "missing", sequence: 1, submittedAt: "2026-10-26T10:00:00.000Z", valid: 1, duplicate: 0, elapsedMs: 10, gameData: null },
      { sessionId: "broken", sequence: 2, submittedAt: "2026-10-26T10:00:00.000Z", valid: 1, duplicate: 0, elapsedMs: 10, gameData: "not json" },
      { sessionId: "array", sequence: 3, submittedAt: "2026-10-26T10:00:00.000Z", valid: 1, duplicate: 0, elapsedMs: 10, gameData: "[1,2]" },
    ]);

    await expect(getGameGuessData("silbenmix")).resolves.toEqual([]);
  });
});
