import { describe, expect, it, vi } from "vitest";

import { captureEvent } from "./events";
import { getAnalyticsSession, startAnalyticsSession, updateAnalyticsProgress } from "./gameSession";

describe("captureEvent", () => {
  it("defaults abandoned games to zero found words", () => {
    const client = { capture: vi.fn() };
    captureEvent(client, "game_abandoned", { gameId: "test", dateKey: "2026-12-06", attempts: 2 });
    expect(client.capture).toHaveBeenCalledWith("game_abandoned", {
      gameId: "test", dateKey: "2026-12-06", attempts: 2, foundWordCount: 0,
    });
  });

  it("preserves the reported found-word count", () => {
    const client = { capture: vi.fn() };
    captureEvent(client, "game_abandoned", { gameId: "test", dateKey: "2026-12-06", attempts: 2, foundWordCount: 2 });
    expect(client.capture).toHaveBeenCalledWith("game_abandoned", {
      gameId: "test", dateKey: "2026-12-06", attempts: 2, foundWordCount: 2,
    });
  });

  it("adds the active session and difficulty and closes it only once", () => {
    const client = { capture: vi.fn() };
    const session = startAnalyticsSession("session-test", "2026-12-06", "hard");
    updateAnalyticsProgress("session-test", 3, 2);
    expect(getAnalyticsSession("session-test")).toMatchObject({ attempts: 3, foundWordCount: 2 });
    captureEvent(client, "game_abandoned", {
      gameId: "session-test", dateKey: "2026-12-06", attempts: 3, foundWordCount: 2, reason: "app_backgrounded",
    });
    captureEvent(client, "game_abandoned", { gameId: "session-test", dateKey: "2026-12-06", attempts: 3 });
    expect(client.capture).toHaveBeenCalledTimes(1);
    expect(client.capture).toHaveBeenCalledWith("game_abandoned", expect.objectContaining({
      game_session_id: session.id, difficulty: "hard", attempts: 3, foundWordCount: 2,
    }));
    expect(session.active).toBe(false);
  });

  it("does not attach a session after completion", () => {
    const client = { capture: vi.fn() };
    startAnalyticsSession("completed-test", "2026-12-06");
    captureEvent(client, "game_completed", {
      gameId: "completed-test", dateKey: "2026-12-06", attempts: 1, durationMs: 1, outcome: "won", success: true,
    });
    captureEvent(client, "help_opened", { gameId: "completed-test", source: "manual" });
    expect(client.capture.mock.calls[0]?.[1]).toHaveProperty("game_session_id");
    expect(client.capture.mock.calls[1]?.[1]).not.toHaveProperty("game_session_id");
  });

  it("uses a fresh UUID for each session and links hint and help events", () => {
    const client = { capture: vi.fn() };
    const first = startAnalyticsSession("help-test", "2026-12-06");
    const second = startAnalyticsSession("help-test", "2026-12-06");
    expect(second.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(second.id).not.toBe(first.id);
    captureEvent(client, "hint_used", { gameId: "help-test", dateKey: "2026-12-06" });
    captureEvent(client, "help_closed", { gameId: "help-test", source: "manual", duration_seconds: 2 });
    expect(client.capture.mock.calls[0]?.[1]).toHaveProperty("game_session_id", second.id);
    expect(client.capture.mock.calls[1]?.[1]).toHaveProperty("game_session_id", second.id);
    expect(client.capture.mock.calls[0]?.[1]).not.toHaveProperty("difficulty");
  });
});
