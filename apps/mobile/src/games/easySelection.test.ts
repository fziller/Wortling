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
vi.mock("@/storage/recentRounds", () => ({
  pickFreshRound: (_game: string, pick: () => unknown) => pick(),
}));

import { getScheduledDailyKniffDates, getScheduledDailyPuzzle } from "@/dailyKniffe/schedule";
import { initializeEasyRounds, recordEasyRoundStart, useEasyRound } from "@/onboarding/easyRounds";
import { createNextWortcodeGame, createScheduledWortcodeGame } from "./wortcode/daily";
import { createNextWorttrefferGame, createScheduledWorttrefferGame } from "./worttreffer/daily";

beforeEach(() => storage.data.clear());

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

  it.each(["worttreffer", "wortcode"] as const)(
    "uses normal selection after five started %s rounds, regardless of the other game",
    async (game) => {
      await initializeEasyRounds();
      const other = game === "worttreffer" ? "wortcode" : "worttreffer";
      const create = game === "worttreffer" ? createNextWorttrefferGame : createNextWortcodeGame;
      const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
      try {
        recordEasyRoundStart(other, "other-round");
        for (let i = 0; i < 5; i++) {
          expect(await useEasyRound(game)).toBe(true);
          const round = create(undefined, "test", "klassisch", undefined, await useEasyRound(game));
          expect(game === "worttreffer" ? [4, 5] : [5]).toContain(round.puzzle.wordLength);
          recordEasyRoundStart(game, `${game}-${i}`);
          recordEasyRoundStart(game, `${game}-${i}`);
        }
        expect(await useEasyRound(game)).toBe(false);
        expect(create(undefined, "test", "klassisch", undefined, await useEasyRound(game)).puzzle.wordLength).toBe(7);
        expect(await useEasyRound(other)).toBe(true);
      } finally {
        random.mockRestore();
      }
    },
  );

  it.each(["worttreffer", "wortcode"] as const)(
    "preserves scheduled hard %s puzzles before and after the introductory rounds",
    async (game) => {
      await initializeEasyRounds();
      const date = getScheduledDailyKniffDates().find((key) => getScheduledDailyPuzzle(game, key)?.difficulty === "hard");
      expect(date).toBeDefined();
      const scheduled = getScheduledDailyPuzzle(game, date!)!;
      const create = game === "worttreffer" ? createScheduledWorttrefferGame : createScheduledWortcodeGame;

      for (let phase = 0; phase < 2; phase++) {
        const result = create(date!, scheduled);
        expect(result.puzzle).toMatchObject({
          id: scheduled.puzzleId,
          answer: scheduled.answer,
          wordLength: 7,
        });
        if (game === "wortcode") expect(result.puzzle).toHaveProperty("difficulty", "hard");
        for (let i = 0; i < 5; i++) recordEasyRoundStart(game, `${game}-${i}`);
        expect(await useEasyRound(game)).toBe(false);
      }
    },
  );
});
