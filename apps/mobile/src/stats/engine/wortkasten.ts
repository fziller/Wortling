import type { GameEventDataRow } from "../repository";
import type { GameSessionRow } from "../types";

export type WortkastenStats = {
  rounds: number;
  solvedRate: number;
  averageMovesOnWin: number | null;
  averageOverOptimal: number | null;
  averageRevealCoverage: number | null;
  averageHints: number | null;
};

function numberValue(metadata: Record<string, unknown>, key: string): number | null {
  const value = metadata[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function average(values: readonly number[]): number | null {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

export function computeWortkastenStats(sessions: readonly GameSessionRow[], events: readonly GameEventDataRow[]): WortkastenStats {
  const rounds = sessions.filter((session) => session.gameId === "wortkasten");
  const eventBySession = new Map(events.filter((event) => event.type === "round_finished").map((event) => [event.sessionId, event]));
  const wins = rounds.filter((session) => session.outcome === "won");
  const revealCoverage: number[] = [];
  const winMoves: number[] = [];
  const overOptimal: number[] = [];

  for (const session of rounds) {
    const metadata = eventBySession.get(session.id)?.metadata;
    if (!metadata) continue;
    const moves = numberValue(metadata, "moves");
    const minimumMoves = numberValue(metadata, "minimumMoves");
    if (session.outcome === "won" && moves !== null) winMoves.push(moves);
    if (session.outcome === "won" && moves !== null && minimumMoves !== null) overOptimal.push(moves - minimumMoves);
    if (session.outcome === "revealed") {
      const coverage = numberValue(metadata, "finalCoverage");
      if (coverage !== null) revealCoverage.push(coverage);
    }
  }

  return {
    rounds: rounds.length,
    solvedRate: rounds.length ? wins.length / rounds.length : 0,
    averageMovesOnWin: average(winMoves),
    averageOverOptimal: average(overOptimal),
    averageRevealCoverage: average(revealCoverage),
    averageHints: average(rounds.map((session) => session.hintCount)),
  };
}
