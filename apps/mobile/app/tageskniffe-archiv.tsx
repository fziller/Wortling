import { useFocusEffect, useRouter } from "expo-router";
import { usePostHog } from "posthog-react-native";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInUp } from "react-native-reanimated";

import { captureEvent } from "@/analytics/events";
import { Screen } from "@/components/Screen";
import { getBerlinDateKey } from "@/daily/date";
import { DAILY_KNIFFE_ARCHIVE_LOOKBACK_DAYS } from "@/dailyKniffe/archive";
import { getPastScheduledDailyKniffDates, getScheduledDailyKniff } from "@/dailyKniffe/schedule";
import { tokens } from "@/design/tokens";
import { gameRegistry } from "@/games/registry";
import { isDailyKniffCompleted } from "@/dailyKniffe";
import { loadProgressForGames, type StoredProgress } from "@/storage/progress";

type ArchiveDay = {
  dateKey: string;
  completed: number;
  total: number;
  progress: Record<string, StoredProgress | null>;
};

export default function TageskniffeArchivScreen() {
  const router = useRouter();
  const posthog = usePostHog();
  const [days, setDays] = useState<ArchiveDay[]>([]);
  const [calendarDays, setCalendarDays] = useState<ArchiveDay[]>([]);

  useFocusEffect(useCallback(() => {
    let active = true;
    const today = getBerlinDateKey();
    const dates = getPastScheduledDailyKniffDates(today).slice(-DAILY_KNIFFE_ARCHIVE_LOOKBACK_DAYS).reverse();

    captureEvent(posthog, "screen_viewed", { screen: "daily_kniffe_archive" });

    Promise.all(dates.map(async (dateKey): Promise<ArchiveDay | null> => {
      const bundle = getScheduledDailyKniff(dateKey);
      if (!bundle) return null;
      const gameIds = bundle.puzzles.map((puzzle) => puzzle.gameId);
      const progress = await loadProgressForGames(gameIds, dateKey, "daily");
      const completed = bundle.puzzles.filter((puzzle) => isDailyKniffCompleted(progress[puzzle.gameId])).length;
      return { dateKey, completed, total: bundle.puzzles.length, progress };
    })).then((results) => {
      if (!active) return;
      const resolved = results.filter((day): day is ArchiveDay => day !== null);
      setCalendarDays(resolved.slice(0, 28).reverse());
      const incomplete = resolved.filter((day) => day.completed < day.total);
      setDays(incomplete);
      captureEvent(posthog, "daily_kniffe_archive_viewed", { availableDays: incomplete.length });
    }).catch(() => {
      if (active) setDays([]);
    });

    return () => { active = false; };
  }, [posthog]));

  function openDay(day: ArchiveDay) {
    const bundle = getScheduledDailyKniff(day.dateKey);
    const next = bundle?.puzzles.find((puzzle) => !isDailyKniffCompleted(day.progress[puzzle.gameId]));
    if (!next) return;
    const game = gameRegistry[next.gameId];
    if (!game) return;
    captureEvent(posthog, "daily_kniffe_archive_opened", { dateKey: day.dateKey, completed: day.completed, total: day.total });
    router.push({ pathname: game.route as never, params: { dateKey: day.dateKey, scope: "daily_archive" } });
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.kicker}>TAGESKNIFFE</Text>
          <Text style={styles.title}>Vergangene Tage</Text>
          <Text style={styles.subtitle}>Hol offene Rätsel in deinem Tempo nach.</Text>
        </View>

        <View style={styles.notice}>
          <Text style={styles.noticeText}>Archiv-Runden zählen zu deinen Statistiken, aber nicht zur aktuellen Serie.</Text>
        </View>

        <View style={styles.calendar}>
          <View style={styles.calendarHeader}>
            <Text style={styles.calendarTitle}>Rückblick</Text>
            <Text style={styles.calendarLegend}>○ offen · ✓ erledigt</Text>
          </View>
          <View style={styles.calendarGrid}>
            {calendarDays.map((day) => {
              const complete = day.completed === day.total;
              return (
                <View key={day.dateKey} style={[styles.calendarDay, complete ? styles.calendarDayDone : styles.calendarDayOpen]}>
                  <Text style={[styles.calendarDate, complete && styles.calendarDateDone]}>{day.dateKey.slice(-2)}</Text>
                  <Text style={[styles.calendarStatus, complete && styles.calendarStatusDone]}>{complete ? "✓" : `${day.completed}/3`}</Text>
                </View>
              );
            })}
          </View>
        </View>

        {days.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Alles aufgeholt.</Text>
            <Text style={styles.emptyCopy}>In den letzten Tagen wartet kein offener Tageskniff auf dich.</Text>
          </View>
        ) : (
          <View style={styles.list}>
            <Text style={styles.listTitle}>Offene Tage</Text>
            {days.map((day, index) => {
              const bundle = getScheduledDailyKniff(day.dateKey)!;
              return (
                <Animated.View entering={FadeInUp.delay(index * 35).duration(tokens.motion.quick)} key={day.dateKey}>
                  <Pressable accessibilityRole="button" onPress={() => openDay(day)} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
                    <View style={styles.cardHeader}>
                      <Text style={styles.date}>{formatDate(day.dateKey)}</Text>
                      <Text style={styles.count}>{day.completed}/{day.total} ERLEDIGT</Text>
                    </View>
                    <View style={styles.games}>
                      {bundle.puzzles.map((puzzle) => {
                        const completed = isDailyKniffCompleted(day.progress[puzzle.gameId]);
                        return <Text key={puzzle.gameId} style={[styles.game, completed && styles.gameDone]}>{completed ? "✓ " : "○ "}{gameRegistry[puzzle.gameId]?.title}</Text>;
                      })}
                    </View>
                    <Text style={styles.action}>{day.completed ? "Fortsetzen" : "Spielen"}</Text>
                  </Pressable>
                </Animated.View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

function formatDate(dateKey: string): string {
  return new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${dateKey}T12:00:00`));
}

const styles = StyleSheet.create({
  content: { gap: tokens.space.lg, paddingBottom: tokens.space.xl, paddingTop: tokens.space.lg },
  header: { gap: tokens.space.xs },
  kicker: { color: tokens.color.primaryDark, fontFamily: tokens.font.ui.semibold, fontSize: 11, letterSpacing: 1 },
  title: { color: tokens.color.ink, fontFamily: tokens.font.brand, fontSize: 30 },
  subtitle: { color: tokens.color.muted, fontFamily: tokens.font.ui.regular, fontSize: 15 },
  notice: { backgroundColor: tokens.surface.subdued, borderRadius: tokens.radius.control, padding: tokens.space.md },
  noticeText: { color: tokens.color.muted, fontFamily: tokens.font.ui.medium, fontSize: tokens.type.small, lineHeight: 18 },
  calendar: { backgroundColor: tokens.surface.raised, borderRadius: tokens.radius.surface, gap: tokens.space.md, padding: tokens.space.md },
  calendarHeader: { alignItems: "baseline", flexDirection: "row", justifyContent: "space-between", gap: tokens.space.sm },
  calendarTitle: { color: tokens.color.ink, fontFamily: tokens.font.ui.semibold, fontSize: 16 },
  calendarLegend: { color: tokens.color.muted, fontFamily: tokens.font.ui.regular, fontSize: 10 },
  calendarGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  calendarDay: { alignItems: "center", borderRadius: tokens.radius.control, gap: 1, justifyContent: "center", minHeight: 38, width: "13%" },
  calendarDayOpen: { backgroundColor: tokens.surface.subdued },
  calendarDayDone: { backgroundColor: tokens.surface.chip, opacity: 0.6 },
  calendarDate: { color: tokens.color.ink, fontFamily: tokens.font.ui.semibold, fontSize: 12 },
  calendarDateDone: { color: tokens.color.muted },
  calendarStatus: { color: tokens.color.primaryDark, fontFamily: tokens.font.ui.medium, fontSize: 9 },
  calendarStatusDone: { color: tokens.semantic.correct },
  list: { gap: tokens.space.sm },
  listTitle: { color: tokens.color.ink, fontFamily: tokens.font.ui.semibold, fontSize: 18 },
  card: { backgroundColor: tokens.surface.raised, borderRadius: tokens.radius.surface, gap: tokens.space.sm, padding: tokens.space.lg, shadowColor: tokens.color.shadow, shadowOpacity: 0.06, shadowOffset: { width: 0, height: 5 }, shadowRadius: 12 },
  cardHeader: { alignItems: "center", flexDirection: "row", gap: tokens.space.sm, justifyContent: "space-between" },
  date: { color: tokens.color.ink, flex: 1, fontFamily: tokens.font.ui.semibold, fontSize: 16 },
  count: { color: tokens.color.primaryDark, fontFamily: tokens.font.ui.semibold, fontSize: 10 },
  games: { gap: 4 },
  game: { color: tokens.color.muted, fontFamily: tokens.font.ui.regular, fontSize: 13 },
  gameDone: { color: tokens.semantic.correct },
  action: { color: tokens.color.primary, fontFamily: tokens.font.ui.semibold, fontSize: 14, marginTop: tokens.space.xs },
  empty: { alignItems: "center", backgroundColor: tokens.surface.raised, borderRadius: tokens.radius.surface, gap: tokens.space.xs, padding: tokens.space.xl },
  emptyTitle: { color: tokens.color.ink, fontFamily: tokens.font.ui.semibold, fontSize: 18 },
  emptyCopy: { color: tokens.color.muted, fontFamily: tokens.font.ui.regular, fontSize: 14, textAlign: "center" },
  pressed: { opacity: 0.72 },
});
