import { useEffect, useState } from "react";
import { achievementLabels, achievementSessions, isFirstAchievement, type AchievementGame } from "./achievements";
import { getAllSessions, getGameEventData } from "./repository";

export function useAchievement(game: AchievementGame, puzzleId: string) {
  const [result, setResult] = useState<{ puzzleId: string; label: string } | null>(null);
  useEffect(() => { setResult(null); }, [puzzleId]);
  function check(sessionId: string) {
    void Promise.all([getAllSessions(), getGameEventData(game)]).then(([sessions, events]) => {
      if (isFirstAchievement(sessionId, achievementSessions(game, sessions, events))) setResult({ puzzleId, label: achievementLabels[game] });
    }).catch(() => {});
  }
  return { achievement: result?.puzzleId === puzzleId ? result.label : null, check };
}
