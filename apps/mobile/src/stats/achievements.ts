import type { GameEventDataRow } from "./repository";
import type { GameSessionRow } from "./types";

export const achievementLabels = {
  wortleiter: "Kürzesten Weg gefunden",
  wortkasten: "Mit minimaler Wortanzahl gelöst",
} as const;
export type AchievementGame = keyof typeof achievementLabels;

export function achievementSessions(game: AchievementGame, sessions: readonly GameSessionRow[], events: readonly GameEventDataRow[]): GameSessionRow[] {
  return sessions.filter((session) => {
    if (session.gameId !== game || session.outcome !== "won" || session.hintCount !== 0 || session.continuedAfterLoss || !session.completedAt || session.schemaVersion < 3 || session.roundScope !== "free") return false;
    const ownEvents = events.filter((event) => event.sessionId === session.id && event.type === "round_finished");
    return ownEvents.some(({ metadata }) => {
      if (game === "wortkasten") return typeof metadata.moves === "number" && typeof metadata.minimumMoves === "number" && metadata.moves === metadata.minimumMoves && metadata.revealed === false;
      return typeof metadata.moves === "number" && typeof metadata.minimumMoves === "number" && metadata.moves === metadata.minimumMoves;
    });
  });
}

export function isFirstAchievement(sessionId: string, sessions: readonly GameSessionRow[]): boolean {
  const current = sessions.find((session) => session.id === sessionId);
  return Boolean(current?.completedAt && !sessions.some((session) => session.id !== sessionId && session.completedAt !== null && session.completedAt <= current.completedAt!));
}
