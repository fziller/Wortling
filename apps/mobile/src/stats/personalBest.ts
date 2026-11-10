import type { GameSessionRow } from "./types";
import type { GameEventDataRow } from "./repository";

export type PersonalBestGame = "worttreffer" | "anagramm" | "formwort" | "wortcode" | "wortschmelze" | "between" | "galgenwort";
export type PersonalBest = { value: number; previous: number; wordLength: number; gameId: PersonalBestGame };
export type PersonalBestSummary = Omit<PersonalBest, "previous">;

function isBestGame(gameId: string): gameId is PersonalBestGame {
  return gameId === "worttreffer" || gameId === "anagramm" || gameId === "formwort" || gameId === "wortcode" || gameId === "wortschmelze" || gameId === "between" || gameId === "galgenwort";
}

function withGalgenwortMetrics(sessions: readonly GameSessionRow[], events: readonly GameEventDataRow[]): GameSessionRow[] {
  const metrics = new Map(events.filter((event) => event.type === "round_finished").map((event) => [event.sessionId, event.metadata]));
  return sessions.map((session) => {
    if (session.gameId !== "galgenwort") return session;
    const data = metrics.get(session.id);
    if (!data || typeof data.wordLength !== "number" || !Number.isInteger(data.wordLength) || data.wordLength < 1 || typeof data.wrongLetters !== "number" || !Number.isInteger(data.wrongLetters) || data.wrongLetters < 0) return { ...session, wordLength: null };
    return { ...session, wordLength: data.wordLength, attemptCount: data.wrongLetters + 1 };
  });
}

export function computePersonalBests(rawSessions: readonly GameSessionRow[], events: readonly GameEventDataRow[] = []): PersonalBestSummary[] {
  const sessions = withGalgenwortMetrics(rawSessions, events);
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

export function findPersonalBest(rawSessions: readonly GameSessionRow[], sessionId: string, events: readonly GameEventDataRow[] = []): PersonalBest | null {
  const sessions = withGalgenwortMetrics(rawSessions, events);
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
  return session.attemptCount - (session.gameId === "anagramm" || session.gameId === "galgenwort" ? 1 : 0);
}

function eligible(session: GameSessionRow, sessions: readonly GameSessionRow[]): boolean {
  if (session.outcome !== "won" || session.hintCount !== 0 || session.wordLength === null || session.attemptCount < 1 || session.continuedAfterLoss || !session.puzzleId || session.schemaVersion < 3) return false;
  if (session.roundScope === "free") return session.puzzleId.startsWith(session.gameId === "between" || session.gameId === "galgenwort" ? `${session.gameId}-` : `${session.gameId}-next-`);
  if (session.roundScope !== "daily" && session.roundScope !== "daily_archive") return false;
  // Ambiguous historical archive continuations are excluded rather than mistaken for first attempts.
  return sessions.filter((other) => other.gameId === session.gameId && other.playDate === session.playDate && other.puzzleId === session.puzzleId && (other.roundScope === "daily" || other.roundScope === "daily_archive")).length === 1;
}
