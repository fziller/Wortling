import { allowedGuesses } from "./content";
import { generatedWordMeta } from "./generated/wordMeta";
import { buildPatternBuckets, getWortleiterNeighbors, isValidTransition, normalizeWortleiterWord } from "./generator";
import type { WortleiterPuzzle, WortleiterState, WortleiterSubmitResult } from "./types";

const allowedGuessSet = new Set<string>(allowedGuesses);
let hintBuckets: Map<string, string[]> | null = null;
let familiarityScores: Map<string, number> | null = null;

// One graph for guesses, hints, revealed solutions and shortest distances:
// the same accepted dictionary the submit check uses (core + bio pack).
function getHintBuckets() {
  hintBuckets ??= buildPatternBuckets(allowedGuesses);
  return hintBuckets;
}

// German frequency metadata (Zipf, scaled to integers) is only a secondary
// ranking: it picks the most familiar path among equally short ones, never a
// longer path. Words without metadata (bio pack) rank lowest.
function getFamiliarityScores() {
  if (!familiarityScores) {
    familiarityScores = new Map();
    for (const entry of generatedWordMeta as readonly { word: string; zipf: number }[]) {
      familiarityScores.set(normalizeWortleiterWord(entry.word), Math.round(entry.zipf * 100));
    }
  }
  return familiarityScores;
}

function getFamiliarity(word: string): number {
  return getFamiliarityScores().get(word) ?? 0;
}

// Breadth-first distances back to the target, ignoring used words (except the
// current position). Only reachable words enter the map, so a route built from
// it can never walk into a dead end.
function getDistancesToTarget(target: string, blocked: ReadonlySet<string>): Map<string, number> {
  const buckets = getHintBuckets();
  const distances = new Map<string, number>([[target, 0]]);
  const queue = [target];

  for (let queueIndex = 0; queueIndex < queue.length; queueIndex += 1) {
    const word = queue[queueIndex]!;
    const steps = distances.get(word)!;
    for (const neighbor of getWortleiterNeighbors(word, buckets)) {
      if (distances.has(neighbor) || blocked.has(neighbor)) continue;
      distances.set(neighbor, steps + 1);
      queue.push(neighbor);
    }
  }

  return distances;
}

function compareWords(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

// Among all shortest routes, prefer the one with the highest summed familiarity
// (dynamic programming over the BFS layers, deterministic tie-break by word).
function choosePreferredRoute(start: string, target: string, blocked: ReadonlySet<string>): string[] | null {
  const distances = getDistancesToTarget(target, blocked);
  const steps = distances.get(start);
  if (steps === undefined) return null;
  if (start === target) return [start];

  const buckets = getHintBuckets();
  const scores = new Map<string, number>();
  const nextWords = new Map<string, string>();
  const ordered = [...distances.entries()].sort((a, b) => a[1] - b[1] || compareWords(a[0], b[0]));

  for (const [word, distance] of ordered) {
    if (distance === 0) {
      scores.set(word, 0);
      continue;
    }

    let bestScore = Number.NEGATIVE_INFINITY;
    let bestNext: string | null = null;
    for (const neighbor of getWortleiterNeighbors(word, buckets)) {
      if (distances.get(neighbor) !== distance - 1) continue;
      const candidateScore = (scores.get(neighbor) ?? Number.NEGATIVE_INFINITY) + getFamiliarity(word);
      if (!bestNext || candidateScore > bestScore || (candidateScore === bestScore && compareWords(neighbor, bestNext) < 0)) {
        bestScore = candidateScore;
        bestNext = neighbor;
      }
    }

    if (!bestNext) continue;
    scores.set(word, bestScore);
    nextWords.set(word, bestNext);
  }

  if (!nextWords.has(start)) return null;

  const route = [start];
  while (route[route.length - 1] !== target) {
    const next = nextWords.get(route[route.length - 1]!);
    if (!next) return null;
    route.push(next);
  }

  return route;
}

export { isValidTransition, normalizeWortleiterWord };

export function createWortleiterState(puzzle: WortleiterPuzzle): WortleiterState {
  return {
    puzzleId: puzzle.id,
    words: [normalizeWortleiterWord(puzzle.startWord)],
    status: "playing"
  };
}

export function submitWortleiterGuess(puzzle: WortleiterPuzzle, state: WortleiterState, rawGuess: string): WortleiterSubmitResult {
  const word = normalizeWortleiterWord(rawGuess);
  const previousWord = state.words[state.words.length - 1];

  if (state.status !== "playing") {
    return { ok: false, state, reason: "Diese Runde ist schon beendet." };
  }

  if (Array.from(word).length !== puzzle.wordLength) {
    return { ok: false, state, reason: `Bitte gib ein Wort mit ${puzzle.wordLength} Buchstaben ein.` };
  }

  if (!/^[a-zäöü]+$/u.test(word)) {
    return { ok: false, state, reason: "Bitte nur Buchstaben eingeben." };
  }

  if (word === previousWord) {
    return { ok: false, state, reason: "Du musst einen Buchstaben ändern." };
  }

  if (!allowedGuessSet.has(word)) {
    return { ok: false, state, reason: "Unbekanntes Wort." };
  }

  if (!isValidTransition(previousWord, word)) {
    return { ok: false, state, reason: "Ändere genau einen Buchstaben." };
  }

  if (state.words.includes(word)) {
    return { ok: false, state, reason: "Dieses Wort hast du schon benutzt." };
  }

  const words = [...state.words, word];
  const won = word === normalizeWortleiterWord(puzzle.targetWord);

  return {
    ok: true,
    word,
    state: {
      ...state,
      words,
      status: won ? "won" : "playing"
    }
  };
}

export function undoWortleiterStep(state: WortleiterState): WortleiterState {
  if (state.status !== "playing" || state.words.length <= 1) return state;

  return { ...state, words: state.words.slice(0, -1) };
}

export function revealWortleiterSolution(puzzle: WortleiterPuzzle, state: WortleiterState): WortleiterState {
  const path = findWortleiterRoute(puzzle, state);
  if (!path) return state;
  return {
    ...state,
    playerWords: [...state.words],
    words: [...state.words, ...path.slice(1)],
    status: "revealed"
  };
}

// Shortest route for a fresh puzzle, ranked by familiarity among equal lengths.
// Exposed for the UI so it never needs a precomputed solution.
export function getWortleiterOptimalPath(puzzle: WortleiterPuzzle): string[] | null {
  const start = normalizeWortleiterWord(puzzle.startWord);
  const target = normalizeWortleiterWord(puzzle.targetWord);
  // A legacy stored solution may no longer be shortest (or even valid) in the
  // current dictionary. Never present that fallback as an optimal route.
  return choosePreferredRoute(start, target, new Set());
}

export function findWortleiterRoute(puzzle: WortleiterPuzzle, state: WortleiterState): string[] | null {
  if (state.status !== "playing") return null;
  const start = normalizeWortleiterWord(state.words[state.words.length - 1] ?? puzzle.startWord);
  const target = normalizeWortleiterWord(puzzle.targetWord);
  const blocked = new Set(state.words.slice(0, -1).map(normalizeWortleiterWord));
  blocked.delete(start);

  const route = choosePreferredRoute(start, target, blocked);
  if (route) return route;

  // Old saved rounds can contain words removed from the current accepted graph.
  // Preserve their original route if the current position is on that route.
  if (puzzle.solution) {
    const legacy = puzzle.solution.map(normalizeWortleiterWord);
    const index = legacy.indexOf(start);
    if (index >= 0 && legacy.slice(index + 1).every((word) => !blocked.has(word))) return legacy.slice(index);
  }
  return null;
}

export function getWortleiterHintWord(puzzle: WortleiterPuzzle, state: WortleiterState): string | null {
  return findWortleiterRoute(puzzle, state)?.[1] ?? null;
}

export function applyWortleiterHint(puzzle: WortleiterPuzzle, state: WortleiterState): WortleiterState {
  const word = getWortleiterHintWord(puzzle, state);
  if (!word) return state;

  return { ...state, words: [...state.words, word], status: word === normalizeWortleiterWord(puzzle.targetWord) ? "won" : "playing" };
}

export function getWortleiterRating(puzzle: WortleiterPuzzle, state: WortleiterState): string {
  const steps = Math.max(0, state.words.length - 1);
  // Saved rounds from older content versions may have a different optimum in
  // the current accepted dictionary. Use the displayed path as the baseline.
  const optimalPath = puzzle.version < 7 ? getWortleiterOptimalPath(puzzle) : null;
  const optimalSteps = optimalPath ? optimalPath.length - 1 : puzzle.optimalSteps;
  if (steps <= optimalSteps) return "★★★";
  if (steps === optimalSteps + 1) return "★★";
  return "★";
}
