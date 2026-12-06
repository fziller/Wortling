import { describe, expect, it, vi } from "vitest";

import { captureEvent } from "./events";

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
});
