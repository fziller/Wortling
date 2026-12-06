import { useCallback, useEffect, useRef, useState } from "react";
import { usePostHog } from "posthog-react-native";

import { AnalyticsEvent, captureEvent } from "@/analytics/events";
import { hasSeenGameHelp, markGameHelpSeen } from "@/onboarding/gameHelpStorage";
import { hasStartedGame } from "@/stats/repository";

type UseFirstGameHelpInput = {
  enabled: boolean;
  gameId: string;
  onAutomaticOpen?: () => void;
};

export function useFirstGameHelp({ enabled, gameId, onAutomaticOpen }: UseFirstGameHelpInput) {
  const [visible, setVisible] = useState(false);
  const automaticOpenRef = useRef(onAutomaticOpen);
  const openedRef = useRef<{ time: number; source: "automatic" | "manual" } | null>(null);
  const posthog = usePostHog();

  useEffect(() => {
    automaticOpenRef.current = onAutomaticOpen;
  }, [onAutomaticOpen]);

  useEffect(() => {
    if (!enabled) return;

    let active = true;

    Promise.all([hasSeenGameHelp(gameId), hasStartedGame(gameId)]).then(([hasSeenHelp, hasPlayed]) => {
      if (!active || hasSeenHelp || hasPlayed) return;

      setVisible(true);
      openedRef.current = { time: Date.now(), source: "automatic" };
      automaticOpenRef.current?.();
    }).catch(() => {
      // Stats/storage are best-effort. Do not interrupt gameplay if either read fails.
    });

    return () => {
      active = false;
    };
  }, [enabled, gameId]);

  const open = useCallback(() => {
    if (!openedRef.current) openedRef.current = { time: Date.now(), source: "manual" };
    setVisible(true);
  }, []);
  const close = useCallback(() => {
    const opened = openedRef.current;
    openedRef.current = null;
    if (opened) captureEvent(posthog, AnalyticsEvent.helpClosed, {
      gameId,
      source: opened.source,
      duration_seconds: Math.max(0, Math.floor((Date.now() - opened.time) / 1000)),
    });
    setVisible(false);
    void markGameHelpSeen(gameId);
  }, [gameId, posthog]);

  return { close, open, visible };
}
