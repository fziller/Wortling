import { useEffect, useState } from "react";

import { findPersonalBest, type PersonalBest } from "./personalBest";
import { getAllSessions } from "./repository";

export function usePersonalBest(puzzleId: string) {
  const [result, setResult] = useState<{ puzzleId: string; best: PersonalBest } | null>(null);
  useEffect(() => { setResult(null); }, [puzzleId]);

  function check(sessionId: string) {
    void getAllSessions().then((sessions) => {
      const best = findPersonalBest(sessions, sessionId);
      if (best) setResult({ puzzleId, best });
    }).catch(() => {});
  }

  return { best: result?.puzzleId === puzzleId ? result.best : null, check };
}
