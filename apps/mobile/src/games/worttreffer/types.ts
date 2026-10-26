import type { GameStatus } from "@/games/types";

import type { KeyboardLetterState } from "../../components/WordKeyboard";

export type WorttrefferTileMark = "absent" | "present" | "correct";

export type WorttrefferPuzzle = {
  id: string;
  version: number;
  answer: string;
  wordLength: number;
  maxAttempts: number;
};

export type WorttrefferGuess = {
  value: string;
  marks: WorttrefferTileMark[];
};

export type WorttrefferState = {
  puzzleId: string;
  guesses: WorttrefferGuess[];
  status: GameStatus;
  revealedIndices?: number[];
};

// Stable codes for local stats; the German reason stays the user-facing copy.
export type WorttrefferRejectCode = "round_finished" | "wrong_length" | "invalid_characters" | "unknown_word" | "duplicate_guess";

export type WorttrefferSubmitResult =
  | { ok: true; state: WorttrefferState; guess: WorttrefferGuess }
  | { ok: false; state: WorttrefferState; reason: string; code: WorttrefferRejectCode };

export type WorttrefferLetterStates = Record<string, KeyboardLetterState>;
