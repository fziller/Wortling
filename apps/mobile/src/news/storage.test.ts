import { beforeEach, describe, expect, it, vi } from "vitest";

const storage = vi.hoisted(() => {
  let value: string | null = null;
  return {
    getItem: vi.fn(async () => value),
    setItem: vi.fn(async (_key: string, next: string) => { value = next; }),
    removeItem: vi.fn(async () => { value = null; }),
  };
});
vi.mock("@react-native-async-storage/async-storage", () => ({ default: storage }));

import { hasSeenNews, markNewsSeen } from "./storage";

describe("news dismissal", () => {
  beforeEach(async () => { await storage.removeItem(); });

  it("remembers the dismissed news while allowing a newer ID", async () => {
    expect(await hasSeenNews("first")).toBe(false);
    await markNewsSeen("first");
    expect(await hasSeenNews("first")).toBe(true);
    expect(await hasSeenNews("second")).toBe(false);
    await markNewsSeen("second");
    expect(await hasSeenNews("second")).toBe(true);
  });
});
