import { beforeEach, describe, expect, it, vi } from "vitest";

const storage = vi.hoisted(() => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: vi.fn(async (key: string) => data.get(key) ?? null),
    getAllKeys: vi.fn(async () => [...data.keys()]),
    setItem: vi.fn(async (key: string, value: string) => { data.set(key, value); }),
  };
});
vi.mock("@react-native-async-storage/async-storage", () => ({ default: storage }));

import { initializeEasyRounds, recordEasyRoundStart, useEasyRound } from "./easyRounds";

beforeEach(() => storage.data.clear());

describe("easy rounds", () => {
  it("counts unique started rounds separately for each game", async () => {
    await initializeEasyRounds();
    for (let i = 0; i < 4; i++) recordEasyRoundStart("worttreffer", String(i));
    recordEasyRoundStart("worttreffer", "0");
    expect(await useEasyRound("worttreffer")).toBe(true);
    recordEasyRoundStart("worttreffer", "4");
    expect(await useEasyRound("worttreffer")).toBe(false);
    expect(await useEasyRound("wortcode")).toBe(true);
    await initializeEasyRounds();
    expect(await useEasyRound("worttreffer")).toBe(false);
  });

  it("does not enable the introduction for existing progress", async () => {
    storage.data.set("wortkniff:progress:free:worttreffer:2026-01-01", "{}");
    await initializeEasyRounds();
    expect(await useEasyRound("worttreffer")).toBe(false);
  });
});
