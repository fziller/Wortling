import type { GameSessionRow } from "../types";

export function computeKreuzwortStats(sessions: readonly GameSessionRow[], gameId = "kreuzwort") {
  const rounds = sessions.filter((session) => session.gameId === gameId);
  const decided = rounds.filter((session) => session.outcome === "won" || session.outcome === "lost" || session.outcome === "revealed");
  const average = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

  return {
    rounds: rounds.length,
    solvedRate: decided.length ? decided.filter((session) => session.outcome === "won").length / decided.length : null,
    averageActiveMs: average(decided.map((session) => session.activeDurationMs)),
    averageChecks: average(decided.map((session) => session.attemptCount + session.invalidGuessCount)),
    averageHints: average(decided.map((session) => session.hintCount)),
  };
}
