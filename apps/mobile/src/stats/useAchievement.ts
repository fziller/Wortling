import { useEffect, useState } from "react";
import { achievementLabels, achievementSessions, isFirstAchievement, type AchievementGame } from "./achievements";
import { getAllSessions, getGameEventData, getGameGuessData } from "./repository";

export function useAchievement(game: AchievementGame, puzzleId: string) {
  const [result, setResult] = useState<{ puzzleId: string; label: string } | null>(null);
  useEffect(() => { setResult(null); }, [puzzleId]);
  function check(sessionId: string) {
    void Promise.all([getAllSessions(), getGameEventData(game), game === "wabenwort" || game === "silbenmix" ? getGameGuessData(game) : Promise.resolve([])]).then(([sessions, events, guesses]) => {
      if (isFirstAchievement(sessionId, achievementSessions(game, sessions, events, guesses))) setResult({ puzzleId, label: achievementLabels[game] });
    }).catch(() => {});
  }
  return { achievement: result?.puzzleId === puzzleId ? result.label : null, check };
}
