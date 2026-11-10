import { useEffect, useState } from "react";

import { findPersonalBest, type PersonalBest } from "./personalBest";
import { getAllSessions, getGameEventData } from "./repository";

export function usePersonalBest(puzzleId: string, gameId?: "galgenwort") {
  const [result, setResult] = useState<{ puzzleId: string; best: PersonalBest } | null>(null);
  useEffect(() => { setResult(null); }, [puzzleId]);

  function check(sessionId: string) {
    void Promise.all([getAllSessions(), gameId ? getGameEventData(gameId) : Promise.resolve([])]).then(([sessions, events]) => {
      const best = findPersonalBest(sessions, sessionId, events);
      if (best) setResult({ puzzleId, best });
    }).catch(() => {});
  }

  return { best: result?.puzzleId === puzzleId ? result.best : null, check };
}
