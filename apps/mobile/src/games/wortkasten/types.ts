import type { GameStatus } from "@/games/types";

export type WortkastenSide = readonly [string, string, string];
export type WortkastenSides = readonly [WortkastenSide, WortkastenSide, WortkastenSide, WortkastenSide];
export type WortkastenDifficulty = "easy" | "medium" | "hard";

export type WortkastenPuzzle = {
  id: string;
  version: number;
  sides: WortkastenSides;
  allowedWords: readonly string[];
  solutionWords: readonly string[];
  minimumMoves: number;
  difficulty: WortkastenDifficulty;
};

export type WortkastenState = {
  puzzleId: string;
  chain: readonly string[];
  status: GameStatus;
  startedAt?: string;
  completedAt?: string;
};

export type WortkastenSubmitResult =
  | { ok: true; state: WortkastenState; word: string; covered: number; won: boolean }
  | { ok: false; state: WortkastenState; reason: string };
