import { describe, expect, it, vi } from "vitest";

import { createNextWortcodeGame } from "./wortcode/daily";
import { createNextWorttrefferGame } from "./worttreffer/daily";

describe("introductory word lengths", () => {
  it("limits both games even when the random roll is high", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      expect([4, 5]).toContain(createNextWorttrefferGame(undefined, "test", "klassisch", undefined, true).puzzle.wordLength);
      expect(createNextWortcodeGame(undefined, "test", "klassisch", undefined, true).puzzle.wordLength).toBe(5);
    } finally {
      random.mockRestore();
    }
  });
});
