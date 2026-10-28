import type { WortkastenPuzzle, WortkastenState, WortkastenSubmitResult } from "./types";

type AllowedWords = ReadonlySet<string>;

function normalize(value: string): string {
  return value.normalize("NFC").trim().toLocaleLowerCase("de-DE");
}

export function sideOf(puzzle: WortkastenPuzzle, ch: string): number {
  for (let s = 0; s < 4; s++) {
    if (puzzle.sides[s].includes(ch)) return s;
  }
  return -1;
}

export function isValidWordInChain(puzzle: WortkastenPuzzle, chain: readonly string[], rawWord: string, allowedWords: AllowedWords = new Set(puzzle.solutionWords)): boolean {
  const word = normalize(rawWord);
  if (word.length < 4) return false;
  if (!allowedWords.has(word)) return false;
  if (chain.includes(word)) return false;
  if (chain.length > 0) {
    const previous = chain[chain.length - 1]!;
    if (word[0] !== previous[previous.length - 1]) return false;
  }
  for (let i = 1; i < word.length; i++) {
    const previousSide = sideOf(puzzle, word[i - 1]!);
    const currentSide = sideOf(puzzle, word[i]!);
    if (previousSide < 0 || previousSide === currentSide) return false;
  }
  return true;
}

export function coveredLetters(puzzle: WortkastenPuzzle, chain: readonly string[]): number {
  const set = new Set<string>();
  for (const w of chain) {
    for (const ch of w) set.add(ch);
  }
  return [...set].filter((letter) => sideOf(puzzle, letter) >= 0).length;
}

export function isWon(puzzle: WortkastenPuzzle, chain: readonly string[]): boolean {
  return coveredLetters(puzzle, chain) >= 12;
}

export function createWortkastenState(puzzle: WortkastenPuzzle): WortkastenState {
  return { puzzleId: puzzle.id, chain: [], status: "playing" };
}

export function submitWortkasten(puzzle: WortkastenPuzzle, state: WortkastenState, rawWord: string, allowedWords: AllowedWords = new Set(puzzle.solutionWords)): WortkastenSubmitResult {
  if (state.status !== "playing") return { ok: false, state, reason: "Runde beendet." };
  const word = normalize(rawWord);
  if (word.length < 4) return { ok: false, state, reason: "Wörter brauchen mindestens 4 Buchstaben." };
  if (state.chain.includes(word)) return { ok: false, state, reason: "Dieses Wort hast du schon benutzt." };
  if (!allowedWords.has(word)) return { ok: false, state, reason: "Dieses Wort ist nicht im Wörterbuch." };
  if (state.chain.length > 0 && word[0] !== state.chain[state.chain.length - 1]![state.chain[state.chain.length - 1]!.length - 1]) return { ok: false, state, reason: "Das Wort muss mit dem letzten Buchstaben davor beginnen." };
  if (!isValidWordInChain(puzzle, state.chain, word, allowedWords)) return { ok: false, state, reason: "Zwei aufeinanderfolgende Buchstaben dürfen nicht auf derselben Kante liegen." };
  const chain = [...state.chain, word];
  const won = isWon(puzzle, chain);
  return { ok: true, state: { ...state, chain, status: won ? "won" : "playing", completedAt: won ? new Date().toISOString() : state.completedAt }, word, covered: coveredLetters(puzzle, chain), won };
}

export function applyHint(puzzle: WortkastenPuzzle, state: WortkastenState, allowedWords: readonly string[] = puzzle.solutionWords): WortkastenState {
  if (state.status !== "playing") return state;
  const covered = new Set(state.chain.flatMap((word) => Array.from(word)));
  const allowedWordSet = new Set(allowedWords);
  const candidate = allowedWords.find((word) =>
    isValidWordInChain(puzzle, state.chain, word, allowedWordSet) && Array.from(word).some((letter) => !covered.has(letter)),
  );
  if (!candidate) return state;
  const result = submitWortkasten(puzzle, state, candidate, allowedWordSet);
  return result.ok ? result.state : state;
}

export function revealWortkasten(puzzle: WortkastenPuzzle, state: WortkastenState): WortkastenState {
  return { ...state, chain: [...state.chain], status: "revealed" };
}
