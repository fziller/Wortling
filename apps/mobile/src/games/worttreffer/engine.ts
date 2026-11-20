import { guessWords } from "./content";
import { submitWorttrefferGuess as submitGuess } from "./engine-core";
import type { WorttrefferPuzzle, WorttrefferState } from "./types";

export * from "./engine-core";

const allowedGuesses = new Set(guessWords);

export function submitWorttrefferGuess(
  puzzle: WorttrefferPuzzle,
  state: WorttrefferState,
  rawGuess: string,
  allowed: Pick<ReadonlySet<string>, "has"> = allowedGuesses,
  options: { ignoreAttemptLimit?: boolean } = {},
) {
  return submitGuess(puzzle, state, rawGuess, allowed, options);
}
