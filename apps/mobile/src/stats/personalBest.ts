import type { GameSessionRow } from "./types";

export type PersonalBestGame = "worttreffer" | "anagramm" | "formwort" | "wortcode" | "wortschmelze" | "between";
export type PersonalBest = { value: number; previous: number; wordLength: number; gameId: PersonalBestGame };
export type PersonalBestSummary = Omit<PersonalBest, "previous">;

function isBestGame(gameId: string): gameId is PersonalBestGame {
  return gameId === "worttreffer" || gameId === "anagramm" || gameId === "formwort" || gameId === "wortcode" || gameId === "wortschmelze" || gameId === "between";
}

export function computePersonalBests(sessions: readonly GameSessionRow[]): PersonalBestSummary[] {
  const bests = new Map<string, PersonalBestSummary>();
  for (const session of sessions) {
    if (!isBestGame(session.gameId) || !session.completedAt || !eligible(session, sessions)) continue;
    const key = `${session.gameId}:${session.wordLength}`;
    const value = score(session);
    const previous = bests.get(key);
    if (!previous || value < previous.value) bests.set(key, { gameId: session.gameId, wordLength: session.wordLength!, value });
  }
  return [...bests.values()].sort((a, b) => a.gameId.localeCompare(b.gameId) || a.wordLength - b.wordLength);
}

export function findPersonalBest(sessions: readonly GameSessionRow[], sessionId: string): PersonalBest | null {
  const current = sessions.find((session) => session.id === sessionId);
  if (!current || !isBestGame(current.gameId) || !eligible(current, sessions)) return null;
  const previous = sessions.filter((session) => session.id !== current.id && session.gameId === current.gameId && session.wordLength === current.wordLength
    && session.completedAt !== null && current.completedAt !== null && session.completedAt < current.completedAt && eligible(session, sessions))
    .map((session) => score(session));
  if (!previous.length) return null;
  const best = Math.min(...previous);
  const value = score(current);
  return value < best ? { gameId: current.gameId, wordLength: current.wordLength!, value, previous: best } : null;
}

function score(session: GameSessionRow): number {
  return session.attemptCount - (session.gameId === "anagramm" ? 1 : 0);
}

function eligible(session: GameSessionRow, sessions: readonly GameSessionRow[]): boolean {
  if (session.outcome !== "won" || session.hintCount !== 0 || session.wordLength === null || session.attemptCount < 1 || session.continuedAfterLoss || !session.puzzleId || session.schemaVersion < 3) return false;
  if (session.roundScope === "free") return session.puzzleId.startsWith(session.gameId === "between" ? "between-" : `${session.gameId}-next-`);
  if (session.roundScope !== "daily" && session.roundScope !== "daily_archive") return false;
  // Ambiguous historical archive continuations are excluded rather than mistaken for first attempts.
  return sessions.filter((other) => other.gameId === session.gameId && other.playDate === session.playDate && other.puzzleId === session.puzzleId && (other.roundScope === "daily" || other.roundScope === "daily_archive")).length === 1;
}
