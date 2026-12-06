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
  it("counts unique free rounds across all games, but not daily rounds", async () => {
    await initializeEasyRounds();
    const games = ["worttreffer", "silbenmix", "wabenwort", "formwort"];
    recordEasyRoundStart("wortcode", "daily", "daily");
    recordEasyRoundStart("wortcode", "archive", "daily_archive");
    for (const game of games) recordEasyRoundStart(game, "same-id");
    recordEasyRoundStart("worttreffer", "same-id");
    expect(await useEasyRound("worttreffer")).toBe(true);
    recordEasyRoundStart("wortcode", "same-id");
    expect(await useEasyRound("worttreffer")).toBe(false);
    expect(await useEasyRound("wortcode")).toBe(false);
    await initializeEasyRounds();
    expect(await useEasyRound("worttreffer")).toBe(false);
  });

  it("carries forward rounds recorded by the former per-game counter", async () => {
    storage.data.set("wortkniff:easy-rounds:v1", JSON.stringify({ worttreffer: ["a", "b"], wortcode: ["c", "d"] }));
    expect(await useEasyRound()).toBe(true);
    recordEasyRoundStart("silbenmix", "e");
    expect(await useEasyRound()).toBe(false);
  });

  it("does not enable the introduction for existing progress", async () => {
    storage.data.set("wortkniff:progress:free:worttreffer:2026-01-01", "{}");
    await initializeEasyRounds();
    expect(await useEasyRound("worttreffer")).toBe(false);
  });
});
