import { getBerlinDateKey } from "@/daily/date";
import { getWordLength, isSupportedWordLength, pickRandomTargetWord, type SupportedWordLength } from "@/games/wordLengths";

import { FORMWORT_CONTENT_VERSION, formwortTargetsByLength } from "./content";
import { createFormwortState, createFormwortSymbols } from "./engine";
import { BucketPreset, getWordsByLengthForPreset } from "@/games/wordBuckets";
import type { FormwortPuzzle } from "./types";
import { pickRandomTargetWordWithPack } from "../packs/selection";
import type { PacksSettings } from "@/storage/packs";
import { pickFreshRound } from "@/storage/recentRounds";
import type { ScheduledDailyPuzzle } from "@/dailyKniffe/schedule";

type FormwortWordLength = Exclude<SupportedWordLength, 4>;

const maxAttemptsByLength = { 5: 6, 6: 7, 7: 8 } as const satisfies Record<FormwortWordLength, number>;

export function createDailyFormwortGame(date = new Date(), preset: BucketPreset = "klassisch", packs?: PacksSettings) {
  const dateKey = getBerlinDateKey(date);

  return createNextFormwortGame(undefined, dateKey, preset, packs);
}

export function createScheduledFormwortGame(dateKey: string, entry: ScheduledDailyPuzzle) {
  if (entry.gameId !== "formwort") throw new Error("Expected a Formwort Daily puzzle.");
  const puzzle = createFormwortPuzzle(entry.answer, entry.wordLength, entry.puzzleId);
  return { dateKey, puzzle, state: createFormwortState(puzzle) };
}

export function createNextFormwortGame(previousAnswer?: string, dateKey = "Freies Spiel", preset: BucketPreset = "klassisch", packs?: PacksSettings, easy = false) {
  const targets = preset === "klassisch" ? formwortTargetsByLength : getWordsByLengthForPreset(preset);
  const weights = easy ? [{ length: 5 as const, weight: 1 }] : undefined;
  const { answer, wordLength } = pickFreshRound(
    "formwort",
    () => packs ? pickRandomTargetWordWithPack(targets, packs, previousAnswer, weights) : pickRandomTargetWord(targets, previousAnswer, weights),
    (candidate) => candidate.answer,
  );
  if (!isFormwortWordLength(wordLength)) throw new Error("Formwort only supports 5- to 7-letter words.");
  const puzzle = createFormwortPuzzle(answer, wordLength, `formwort-next-${Date.now()}`);

  return { dateKey, puzzle, state: createFormwortState(puzzle) };
}

export function getFormwortMaxAttempts(wordLength: FormwortWordLength): number {
  return maxAttemptsByLength[wordLength];
}

export function createFormwortPuzzle(answer: string, wordLength: FormwortWordLength, id: string): FormwortPuzzle {
  return {
    id,
    version: FORMWORT_CONTENT_VERSION,
    answer,
    wordLength,
    maxAttempts: getFormwortMaxAttempts(wordLength),
    symbols: createFormwortSymbols(answer)
  };
}

export function restoreFormwortPuzzle(value: unknown): FormwortPuzzle | null {
  const item = value as Partial<FormwortPuzzle> | null | undefined;
  if (!item || typeof item.answer !== "string") return null;

  const inferredLength = getWordLength(item.answer);
  const wordLength = isFormwortWordLength(item.wordLength) ? item.wordLength : isFormwortWordLength(inferredLength) ? inferredLength : null;
  if (!wordLength || inferredLength !== wordLength) return null;

  const symbols = Array.isArray(item.symbols) && item.symbols.length === wordLength ? item.symbols.map(String) : createFormwortSymbols(item.answer);

  return {
    id: typeof item.id === "string" ? item.id : `formwort-restored-${Date.now()}`,
    version: typeof item.version === "number" ? item.version : FORMWORT_CONTENT_VERSION,
    answer: item.answer,
    wordLength,
    maxAttempts: typeof item.maxAttempts === "number" && item.maxAttempts > 0 ? item.maxAttempts : getFormwortMaxAttempts(wordLength),
    symbols,
  };
}

function isFormwortWordLength(value: unknown): value is FormwortWordLength {
  return isSupportedWordLength(value) && value !== 4;
}
