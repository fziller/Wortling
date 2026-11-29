import { useCallback, useRef } from "react";

import { captureEvent, type AnalyticsClient } from "./events";
import { loadBackgroundSetting } from "@/storage/settings";

export function useGameStarted(client: AnalyticsClient, gameId: string, dateKey: string) {
  const startedRounds = useRef(new Set<string>());

  return useCallback((puzzleId: string) => {
    const roundId = `${dateKey}:${puzzleId}`;
    if (startedRounds.current.has(roundId)) return;

    startedRounds.current.add(roundId);
    void loadBackgroundSetting().then((background) => {
      captureEvent(client, "game_started", {
        gameId,
        dateKey,
        background: process.env.EXPO_PUBLIC_STORE_SCREENSHOTS === "1" ? "static" : background,
      });
    });
  }, [client, dateKey, gameId]);
}
