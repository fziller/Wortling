import { useFocusEffect, useRouter } from "expo-router";
import { usePostHog } from "posthog-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";

import { Screen } from "@/components/Screen";
import { AnalyticsEvent, captureEvent } from "@/analytics/events";
import { getBerlinDateKey } from "@/daily/date";
import { generateDailyKniffe, getDailyKniffeSummary, isDailyKniffCompleted } from "@/dailyKniffe";
import { tokens } from "@/design/tokens";
import { gameRegistry, games } from "@/games/registry";
import { DailyKniffeCard } from "@/home/DailyKniffeCard";
import { DailyKniffeRewardModal } from "@/home/DailyKniffeRewardModal";
import { GameCard } from "@/home/GameCard";
import { HOME_HEADER_BACKGROUND, HomeTopBar } from "@/home/HomeTopBar";
import { successHaptic } from "@/haptics";
import { homeOrder } from "@/home/homeMeta";
import { updateBadgeCount } from "@/notifications/badge";
import { scheduleDailyReminder } from "@/notifications/scheduler";
import { currentNews } from "@/news/current";
import { NewsBanner, newsLayout } from "@/news/NewsBanner";
import { NewsModal } from "@/news/NewsModal";
import { hasSeenNews, markNewsSeen } from "@/news/storage";
import { OnboardingModal } from "@/onboarding/OnboardingModal";
import { claimFirstInstallOnboarding, hasSeenOnboarding, markOnboardingSeen } from "@/onboarding/storage";
import { loadDailyKniffeSeedOverride } from "@/storage/dailyKniffeDev";
import { hasSeenDailyKniffeReward, markDailyKniffeRewardSeen } from "@/dailyKniffe/rewardStorage";
import { hasUnfinishedArchivedDailyKniffe } from "@/dailyKniffe/archive";
import { loadCurrentWinDayStreak } from "@/stats/freeStats";
import { isStartedProgress, loadProgressForGames, type StoredProgress } from "@/storage/progress";
import { hydrateRecentRounds } from "@/storage/recentRounds";
import { loadBetaGamesEnabled } from "@/storage/settings";

export default function HomeScreen() {
  const router = useRouter();
  const posthog = usePostHog();
  const dateKey = getBerlinDateKey();
  const [progressByGame, setProgressByGame] = useState<Record<string, StoredProgress | null>>({});
  const [freeProgressByGame, setFreeProgressByGame] = useState<Record<string, StoredProgress | null>>({});
  const [dailyRewardVisible, setDailyRewardVisible] = useState(false);
  const [onboardingVisible, setOnboardingVisible] = useState(false);
  const [newsVisible, setNewsVisible] = useState(false);
  const [newsAvailable, setNewsAvailable] = useState(false);
  const [winDayStreak, setWinDayStreak] = useState({ current: 0, longest: 0, todayIsWinDay: false });
  const [seedOverride, setSeedOverride] = useState<number | undefined>();
  const [dailyRewardSeen, setDailyRewardSeen] = useState(true);
  const [hasUnfinishedArchive, setHasUnfinishedArchive] = useState(false);
  const [betaGamesEnabled, setBetaGamesEnabled] = useState(false);
  const completedEventIds = useRef(new Set<string>());
  const celebratedDateKeys = useRef(new Set<string>());
  const dismissedNews = useRef<string | null>(null);
  const viewedNews = useRef<string | null>(null);
  const installOnboardingOpened = useRef<Promise<number | null> | null>(null);
  const checkedInstallOnboarding = useRef(false);
  const orderedGames = homeOrder
    .map((id) => games.find((game) => game.id === id))
    .filter((game): game is (typeof games)[number] => Boolean(game))
    .filter((game) => betaGamesEnabled || (game.id !== "kreuzwort" && game.id !== "wortsuche"));
  const dailyKniffe = useMemo(() => generateDailyKniffe({
    dateKey,
    devConfig: { seedOverride },
    games,
  }), [dateKey, seedOverride]);
  const dailyKniffeByGame = useMemo(() => new Map(dailyKniffe.map((kniff) => [kniff.gameId, kniff])), [dailyKniffe]);
  const dailyKniffGames = dailyKniffe
    .map((kniff) => gameRegistry[kniff.gameId])
    .filter((game): game is (typeof games)[number] => Boolean(game));
  const dailyKniffCompletedGames = useMemo(() => Object.fromEntries(
    dailyKniffe.map((kniff) => [kniff.gameId, isDailyKniffCompleted(progressByGame[kniff.gameId])]),
  ), [dailyKniffe, progressByGame]);
  const dailyKniffDifficulties = useMemo(() => Object.fromEntries(
    dailyKniffe.flatMap((kniff) => kniff.difficulty ? [[kniff.gameId, kniff.difficulty] as const] : []),
  ) as Record<string, "easy" | "medium" | "hard">, [dailyKniffe]);
  const dailySummary = getDailyKniffeSummary(dailyKniffe, progressByGame);

  useEffect(() => {
    captureEvent(posthog, "screen_viewed", { screen: "home", params: { dateKey } });
    captureEvent(posthog, "daily_kniffe_viewed", { dateKey, total: dailySummary.total });
  }, [dateKey, dailySummary.total, posthog]);

  useFocusEffect(useCallback(() => {
    const backSubscription = BackHandler.addEventListener("hardwareBackPress", () => {
      BackHandler.exitApp();
      return true;
    });
    let mounted = true;
    void loadBetaGamesEnabled().then((enabled) => {
      if (mounted) setBetaGamesEnabled(enabled);
    });

    Promise.all([
      loadDailyKniffeSeedOverride(),
      loadCurrentWinDayStreak(),
      hasSeenOnboarding(),
      currentNews ? hasSeenNews(currentNews.id) : Promise.resolve(true),
      loadProgressForGames(dailyKniffe.map((kniff) => kniff.gameId), dateKey, "daily"),
      hasSeenDailyKniffeReward(dateKey),
      hasUnfinishedArchivedDailyKniffe(dateKey),
      hydrateRecentRounds(),
      loadProgressForGames(["kreuzwort", "wortsuche"], dateKey),
    ]).then(([nextSeedOverride, nextStreak, seenOnboarding, seenNews, progress, seenDailyReward, nextHasUnfinishedArchive, , freeProgress]) => {
      if (!mounted) return;
      setSeedOverride(nextSeedOverride);
      setWinDayStreak(nextStreak);
      setProgressByGame(progress);
      setFreeProgressByGame(freeProgress);
      setDailyRewardSeen(seenDailyReward);
      setHasUnfinishedArchive(nextHasUnfinishedArchive);
      updateBadgeCount(progress, dateKey, nextSeedOverride);
      scheduleDailyReminder().catch(() => {});
      if (!seenOnboarding) setOnboardingVisible(true);
      if (!checkedInstallOnboarding.current) {
        checkedInstallOnboarding.current = true;
        const openedAt = Date.now();
        installOnboardingOpened.current = claimFirstInstallOnboarding(seenOnboarding)
          .then((firstInstall) => firstInstall ? openedAt : null);
      }
      setNewsAvailable(Boolean(currentNews && !seenNews && dismissedNews.current !== currentNews.id));
    }).catch(() => {
      // Streak display is nice-to-have; home must stay offline-safe.
    });

    return () => {
      mounted = false;
      backSubscription.remove();
    };
  }, [dailyKniffe, dateKey, posthog]));

  useEffect(() => {
    if (!currentNews || !newsAvailable || onboardingVisible || viewedNews.current === currentNews.id) return;
    viewedNews.current = currentNews.id;
    captureEvent(posthog, "news_viewed", { id: currentNews.id });
  }, [newsAvailable, onboardingVisible, posthog]);

  useEffect(() => {
    for (const kniff of dailyKniffe) {
      if (!isDailyKniffCompleted(progressByGame[kniff.gameId]) || completedEventIds.current.has(kniff.id)) continue;

      completedEventIds.current.add(kniff.id);
      captureEvent(posthog, "daily_kniff_completed", { dateKey, gameId: kniff.gameId });
    }
  }, [dateKey, dailyKniffe, posthog, progressByGame]);

  useEffect(() => {
    if (!dailySummary.isComplete || !winDayStreak.todayIsWinDay || dailyRewardSeen || celebratedDateKeys.current.has(dateKey)) return;

    celebratedDateKeys.current.add(dateKey);
    markDailyKniffeRewardSeen(dateKey).then(() => {
      successHaptic();
      captureEvent(posthog, "daily_kniffe_all_completed", { dateKey, streak: winDayStreak.current });
      captureEvent(posthog, "daily_streak_updated", { dateKey, streak: winDayStreak.current });
      setDailyRewardSeen(true);
      setDailyRewardVisible(true);
    });
  }, [dailyRewardSeen, dateKey, dailySummary.isComplete, posthog, winDayStreak]);

  function openDailyKniff(gameId: string) {
    const game = gameRegistry[gameId];
    if (!game) return;

    captureEvent(posthog, "daily_kniff_opened", {
      dateKey,
      gameId,
      completed: String(isDailyKniffCompleted(progressByGame[gameId])),
    });

    router.push({ pathname: game.route as never, params: { dateKey, scope: "daily" } });
  }

  async function closeOnboarding(action: "started" | "dismissed") {
    const opening = installOnboardingOpened.current;
    installOnboardingOpened.current = null;
    const closedAt = Date.now();
    const openedAt = await opening;
    if (openedAt !== null && openedAt !== undefined) captureEvent(posthog, AnalyticsEvent.installOnboardingSeen, {
      action,
      duration_seconds: Math.max(0, Math.floor((closedAt - openedAt) / 1000)),
    });
    await markOnboardingSeen();
    setOnboardingVisible(false);
    captureEvent(posthog, "onboarding_completed", { dateKey, action });
  }

  function dismissNews() {
    if (!currentNews) return;
    dismissedNews.current = currentNews.id;
    setNewsAvailable(false);
    void markNewsSeen(currentNews.id);
    captureEvent(posthog, "news_dismissed", { id: currentNews.id });
  }

  function openNews() {
    if (!currentNews) return;
    setNewsVisible(true);
    captureEvent(posthog, "news_opened", { id: currentNews.id });
  }

  function openNextDailyKniff() {
    const next = dailyKniffe.find((kniff) => !isDailyKniffCompleted(progressByGame[kniff.gameId]));
    if (next) openDailyKniff(next.gameId);
  }

  return (
    <Screen header={<HomeTopBar onHelp={() => setOnboardingVisible(true)} />} headerBackgroundColor={HOME_HEADER_BACKGROUND}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {currentNews && newsAvailable && !onboardingVisible ? (
          <NewsBanner news={currentNews} onDismiss={dismissNews} onOpen={openNews} />
        ) : null}
        <Animated.View layout={newsLayout} style={styles.homeContent}>
        <DailyKniffeCard
          completedGames={dailyKniffCompletedGames}
          difficulties={dailyKniffDifficulties}
          games={dailyKniffGames}
          onContinue={openNextDailyKniff}
          onOpenArchive={hasUnfinishedArchive ? () => router.push("/tageskniffe-archiv" as never) : undefined}
          onOpenGame={openDailyKniff}
          streakCurrent={winDayStreak.current}
          summary={dailySummary}
        />

        <View style={styles.gameList}>
          {orderedGames.map((game) => {
            const dailyKniff = dailyKniffeByGame.get(game.id);

            return (
              <GameCard
                dailyKniffComplete={isDailyKniffCompleted(progressByGame[game.id])}
                game={game}
                hasDailyKniff={Boolean(dailyKniff)}
                inProgress={isStartedProgress(freeProgressByGame[game.id] ?? progressByGame[game.id])}
                key={game.id}
                onPress={() => router.push(game.route as never)}
                status={progressByGame[game.id]?.status}
              />
            );
          })}
        </View>
        </Animated.View>
      </ScrollView>
      <DailyKniffeRewardModal
        dateKey={dateKey}
        onClose={() => setDailyRewardVisible(false)}
        onShare={() => captureEvent(posthog, "result_shared", { dateKey, scope: "daily_kniffe", outcome: "won" })}
        onViewed={() => captureEvent(posthog, "result_viewed", { dateKey, scope: "daily_kniffe", outcome: "won", success: true })}
        streak={winDayStreak.current}
        total={dailySummary.total || 3}
        visible={dailyRewardVisible}
      />
      <OnboardingModal
        onClose={() => closeOnboarding("dismissed")}
        onStart={async () => {
          await closeOnboarding("started");
          router.push("/games/worttreffer");
        }}
        visible={onboardingVisible}
      />
      {currentNews ? <NewsModal news={currentNews} onClose={() => setNewsVisible(false)} visible={newsVisible && !onboardingVisible} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: tokens.space.xl,
    paddingTop: tokens.space.lg,
  },
  homeContent: { gap: tokens.space.lg },
  gameList: {
    gap: tokens.space.sm,
  },
});
