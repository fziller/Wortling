import { getAnalyticsSession } from "./gameSession";

type AnalyticsValue = string | number | boolean | null | AnalyticsValue[] | { [key: string]: AnalyticsValue };
type AnalyticsProperties = Record<string, AnalyticsValue>;
type SessionProperties = { game_session_id?: string };
type GameSessionProperties = SessionProperties & { difficulty?: string };

export const AnalyticsEvent = {
  gameStarted: "game_started",
  gameCompleted: "game_completed",
  gameAbandoned: "game_abandoned",
  hintUsed: "hint_used",
  helpOpened: "help_opened",
  helpClosed: "help_closed",
  installOnboardingSeen: "install_onboarding_seen",
} as const satisfies Record<string, keyof WortkniffEvents>;

export type WortkniffEvents = {
  game_started: { gameId: string; dateKey: string; background: "nature" | "classic" | "static" } & GameSessionProperties;
  game_completed: { gameId: string; dateKey: string; durationMs: number; attempts: number; outcome: "won" | "lost" | "revealed"; success: boolean; score?: number; rank?: string; foundWordCount?: number; totalWords?: number; pangramCount?: number; highestWordLength?: number } & GameSessionProperties;
  game_abandoned: { gameId: string; dateKey: string; attempts: number; score?: number; foundWordCount?: number; reason?: "app_backgrounded" | "app_terminated" } & GameSessionProperties;
  help_opened: { gameId?: string; screen?: string; dateKey?: string; source?: "automatic" | "manual" } & SessionProperties;
  help_closed: { gameId: string; source: "automatic" | "manual"; duration_seconds: number } & SessionProperties;
  hint_used: { gameId: string; dateKey: string; source?: string } & SessionProperties;
  hint_unavailable: { gameId: string; dateKey: string; reason: "ad_unavailable" | "wallet_empty" | "no_hint_available" };
  game_continued_after_loss: { gameId: string; dateKey: string; attempts: number };
  game_solved_after_loss: { gameId: string; dateKey: string; attempts: number };
  solution_revealed: { gameId: string; dateKey: string; attempts: number; foundWordCount?: number };
  daily_kniffe_viewed: { dateKey: string; total: number };
  daily_kniff_opened: { gameId: string; dateKey: string; completed: string };
  daily_kniff_completed: { gameId: string; dateKey: string };
  daily_kniffe_all_completed: { dateKey: string; streak: number };
  daily_streak_updated: { dateKey: string; streak: number };
  daily_kniffe_archive_viewed: { availableDays: number };
  daily_kniffe_archive_opened: { dateKey: string; completed: number; total: number };
  screen_viewed: { screen: string; params?: Record<string, string> };
  settings_changed: { key: string; value: string };
  result_viewed: { gameId?: string; dateKey: string; scope: "game" | "daily_kniffe"; outcome?: string; success?: boolean };
  game_feedback_submitted: { gameId: string; dateKey: string; rating: "too_easy" | "ok" | "too_hard"; outcome: string };
  result_shared: { gameId?: string; dateKey: string; scope: "game" | "daily_kniffe"; outcome?: string };
  result_share_failed: { gameId: string; dateKey: string; scope: "game"; reason: "native_share_failed" };
  onboarding_completed: { dateKey: string; action: "started" | "dismissed" | "reset" };
  install_onboarding_seen: { action: "started" | "dismissed"; duration_seconds: number };
  notification_tested: { kind: "daily" | "unfinished" | "hint_wallet_full" };
  notification_opened: { kind: "daily" | "unfinished" | "hint_wallet_full" | "unknown"; url?: string };
  notification_permission_result: { granted: boolean; source: "settings" | "dev" | "first_result" };
  notification_reminder_prompt_shown: Record<string, never>;
  notification_reminder_prompt_responded: { response: "accepted" | "declined" };
  news_viewed: { id: string };
  news_opened: { id: string };
  news_dismissed: { id: string };
  store_review_prompt_shown: { source: "first_result" };
  store_review_prompt_responded: { source: "first_result"; response: "accepted" | "declined" };
  store_review_native_requested: { source: "first_result" };
  store_review_store_opened: { source: "first_result" | "settings" };
  store_review_store_unavailable: { source: "first_result" | "settings" };
  ota_update_available: Record<string, never>;
  ota_update_dismissed: Record<string, never>;
  ota_update_restart_pressed: Record<string, never>;
};

export type AnalyticsClient = {
  capture: (event: string, properties?: AnalyticsProperties) => void;
};

export function captureEvent<TEvent extends keyof WortkniffEvents>(client: AnalyticsClient, event: TEvent, properties: WortkniffEvents[TEvent]): void {
  try {
    const payload = properties as AnalyticsProperties;
    const current = typeof payload.gameId === "string" ? getAnalyticsSession(payload.gameId) : null;
    if (event === AnalyticsEvent.gameAbandoned && current && !current.active) return;
    const gameEvent = event === AnalyticsEvent.gameStarted || event === AnalyticsEvent.gameCompleted || event === AnalyticsEvent.gameAbandoned;
    const sessionEvent = gameEvent || event === AnalyticsEvent.hintUsed || event === AnalyticsEvent.helpOpened || event === AnalyticsEvent.helpClosed;
    const extra: AnalyticsProperties = {};
    if (sessionEvent && current?.active && !payload.game_session_id) extra.game_session_id = current.id;
    if (gameEvent && event !== AnalyticsEvent.gameStarted && current?.active && current.difficulty) extra.difficulty = current.difficulty;
    if (event === AnalyticsEvent.gameAbandoned) extra.foundWordCount = 0;
    if ((event === AnalyticsEvent.gameCompleted || event === AnalyticsEvent.gameAbandoned) && current?.active) {
      current.active = false;
      current.endedBy = event === AnalyticsEvent.gameCompleted ? "completed" : payload.reason === "app_backgrounded" ? "background" : "abandoned";
    }
    client.capture(event, { ...extra, ...payload });
  } catch {
    // Analytics must never break offline gameplay.
  }
}
