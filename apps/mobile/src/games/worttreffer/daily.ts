import { getBerlinDateKey } from "@/daily/date";
import { getWordLength, isSupportedWordLength, pickRandomTargetWord, type SupportedWordLength, type WordLengthWeight } from "@/games/wordLengths";

import { WORTTREFFER_CONTENT_VERSION, worttrefferTargetsByLength } from "./content";
import { createWorttrefferState } from "./engine";
import { BucketPreset, getWordsByLengthForPreset } from "@/games/wordBuckets";
import { WorttrefferPuzzle } from "./types";
import { pickRandomTargetWordWithPack } from "../packs/selection";
import type { PacksSettings } from "@/storage/packs";
import { pickFreshRound } from "@/storage/recentRounds";
import type { ScheduledDailyPuzzle } from "@/dailyKniffe/schedule";

const maxAttemptsByLength = { 4: 5, 5: 6, 6: 7, 7: 8 } as const satisfies Record<SupportedWordLength, number>;
const worttrefferWordLengthWeights = [
  { length: 4, weight: 15 },
  { length: 5, weight: 40 },
  { length: 6, weight: 30 },
  { length: 7, weight: 15 },
] as const satisfies readonly WordLengthWeight[];

export function createDailyWorttrefferGame(date = new Date(), preset: BucketPreset = "klassisch", packs?: PacksSettings) {
  const dateKey = getBerlinDateKey(date);

  return createNextWorttrefferGame(undefined, dateKey, preset, packs);
}

/** Restores the immutable schedule entry used by a Daily Kniff. */
export function createScheduledWorttrefferGame(dateKey: string, entry: ScheduledDailyPuzzle) {
  if (entry.gameId !== "worttreffer") throw new Error("Expected a Worttreffer Daily puzzle.");
  const wordLength = entry.wordLength as SupportedWordLength;
  const puzzle = createWorttrefferPuzzle(entry.answer, wordLength, entry.puzzleId);
  return { dateKey, puzzle, state: createWorttrefferState(puzzle) };
}

export function createNextWorttrefferGame(previousAnswer?: string, dateKey = "Freies Spiel", preset: BucketPreset = "klassisch", packs?: PacksSettings, easy = false) {
  const targets = preset === "klassisch" ? worttrefferTargetsByLength : getWordsByLengthForPreset(preset);
  const weights = easy ? worttrefferWordLengthWeights.slice(0, 2) : worttrefferWordLengthWeights;
  const { answer, wordLength } = pickFreshRound(
    "worttreffer",
    () => packs
      ? pickRandomTargetWordWithPack(targets, packs, previousAnswer, weights)
      : pickRandomTargetWord(targets, previousAnswer, weights),
    (candidate) => candidate.answer,
  );
  const puzzle = createWorttrefferPuzzle(answer, wordLength, `worttreffer-next-${Date.now()}`);

  return { dateKey, puzzle, state: createWorttrefferState(puzzle) };
}

export function getWorttrefferMaxAttempts(wordLength: SupportedWordLength): number {
  return maxAttemptsByLength[wordLength];
}

export function createWorttrefferPuzzle(answer: string, wordLength: SupportedWordLength, id: string): WorttrefferPuzzle {
  return {
    id,
    version: WORTTREFFER_CONTENT_VERSION,
    answer,
    wordLength,
    maxAttempts: getWorttrefferMaxAttempts(wordLength),
  };
}

export function restoreWorttrefferPuzzle(value: unknown): WorttrefferPuzzle | null {
  const item = value as Partial<WorttrefferPuzzle> | null | undefined;
  if (!item || typeof item.answer !== "string") return null;

  const inferredLength = getWordLength(item.answer);
  const wordLength = isSupportedWordLength(item.wordLength) ? item.wordLength : isSupportedWordLength(inferredLength) ? inferredLength : null;
  if (!wordLength || inferredLength !== wordLength) return null;

  return {
    id: typeof item.id === "string" ? item.id : `worttreffer-restored-${Date.now()}`,
    version: typeof item.version === "number" ? item.version : WORTTREFFER_CONTENT_VERSION,
    answer: item.answer,
    wordLength,
    maxAttempts: typeof item.maxAttempts === "number" && item.maxAttempts > 0 ? item.maxAttempts : getWorttrefferMaxAttempts(wordLength),
  };
}
