import { useCallback, useRef } from "react";

import { AnalyticsEvent, captureEvent, type AnalyticsClient } from "./events";
import { getAnalyticsSession, startAnalyticsSession } from "./gameSession";
import { loadBackgroundSetting } from "@/storage/settings";

export function useGameStarted(client: AnalyticsClient, gameId: string, dateKey: string) {
  const startedRounds = useRef(new Set<string>());

  return useCallback((puzzleId: string, difficulty?: string) => {
    const roundId = `${dateKey}:${puzzleId}`;
    const previous = getAnalyticsSession(gameId);
    if (startedRounds.current.has(roundId) && previous?.endedBy !== "background") return;

    startedRounds.current.add(roundId);
    const session = startAnalyticsSession(gameId, dateKey, difficulty);
    void loadBackgroundSetting().then((background) => {
      captureEvent(client, AnalyticsEvent.gameStarted, {
        gameId,
        dateKey,
        game_session_id: session.id,
        ...(difficulty ? { difficulty } : {}),
        background: process.env.EXPO_PUBLIC_STORE_SCREENSHOTS === "1" ? "static" : background,
      });
    });
  }, [client, dateKey, gameId]);
}
