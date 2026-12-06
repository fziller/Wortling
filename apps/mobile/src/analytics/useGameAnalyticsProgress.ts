import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { usePostHog } from "posthog-react-native";

import { getBerlinDateKey } from "@/daily/date";
import { AnalyticsEvent, captureEvent } from "./events";
import { clearInactiveAnalyticsSession, getAnalyticsSession, updateAnalyticsProgress } from "./gameSession";

export function useGameAnalyticsProgress(gameId: string, attempts: number, foundWordCount = 0): void {
  const posthog = usePostHog();
  const latest = useRef({ attempts, foundWordCount });
  latest.current = { attempts, foundWordCount };

  useEffect(() => {
    updateAnalyticsProgress(gameId, attempts, foundWordCount);
  }, [gameId, attempts, foundWordCount]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (status) => {
      if (status !== "background") return;
      const session = getAnalyticsSession(gameId);
      if (!session?.active) return;
      captureEvent(posthog, AnalyticsEvent.gameAbandoned, {
        gameId,
        dateKey: getBerlinDateKey(),
        attempts: latest.current.attempts,
        foundWordCount: latest.current.foundWordCount,
        reason: "app_backgrounded",
      });
    });
    return () => {
      subscription.remove();
      clearInactiveAnalyticsSession(gameId);
    };
  }, [gameId, posthog]);
}
