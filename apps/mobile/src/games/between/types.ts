export type GuessDirection = "before" | "after" | "hit";

// Stable codes for local stats; the German reason stays the user-facing copy.
export type GuessRejectCode = "round_finished" | "wrong_length" | "unknown_word" | "duplicate_word" | "outside_range";

export type Guess = {
  word: string;
  direction: GuessDirection;
  percent: number;
};

export type GameStatus = "playing" | "won" | "revealed" | "abandoned";

export type BetweenState = {
  targetWord: string;
  lowerBound: string;
  revealedHintIndices?: number[];
  upperBound: string;
  guesses: Guess[];
  status: GameStatus;
};

export type GuessResult =
  | { ok: true; state: BetweenState; guess: Guess }
  | { ok: false; state: BetweenState; reason: string; code: GuessRejectCode };
