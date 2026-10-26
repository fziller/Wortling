import { Fragment, useEffect } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from "react-native-reanimated";

import { tokens } from "@/design/tokens";

export type WortleiterResultPaths = {
  /** The route the player actually walked, START included. */
  player: readonly string[];
  /** One shortest route START → TARGET, independent of the player route. */
  optimal: readonly string[] | null;
  revealedWithoutPlayerPath?: boolean;
  playerReachedTarget: boolean;
};

export function WortleiterPathComparison({ paths }: { paths: WortleiterResultPaths }) {
  return (
    <View style={styles.wrap}>
      <PathSection key={`player-${paths.player.join("|")}`} label={paths.revealedWithoutPlayerPath ? "Aufgedeckter Weg" : "Dein Weg"} reachedTarget={paths.playerReachedTarget} tone="player" words={paths.player} />
      {paths.optimal && paths.optimal.length > 1 ? (
        <PathSection key={`optimal-${paths.optimal.join("|")}`} label="Kürzester Weg" note="Start → Ziel" reachedTarget tone="optimal" words={paths.optimal} />
      ) : null}
    </View>
  );
}

function PathSection({ label, note, reachedTarget, tone, words }: { label: string; note?: string; reachedTarget: boolean; tone: PathTone; words: readonly string[] }) {
  const steps = Math.max(0, words.length - 1);
  const rows = words.map((word, index) => (
    <Fragment key={`${word}-${index}`}>
      <PathStep index={index} isLast={index === words.length - 1} reachedTarget={reachedTarget} tone={tone} word={word} />
      {index < words.length - 1 ? <Text style={styles.arrow}>↓</Text> : null}
    </Fragment>
  ));

  return (
    <View style={[styles.section, tone === "optimal" ? styles.sectionOptimal : styles.sectionPlayer]}>
      <View style={styles.sectionHeader}>
        <Text accessibilityRole="header" style={styles.sectionLabel}>{label}</Text>
        <Text style={styles.sectionMeta}>
          {note ? `${note} · ` : ""}
          {steps === 1 ? "1 Schritt" : `${steps} Schritte`}
        </Text>
      </View>
      {words.length > 6 ? (
        <ScrollView bounces={false} nestedScrollEnabled showsVerticalScrollIndicator={false} style={styles.pathScroll}>
          {rows}
        </ScrollView>
      ) : (
        <View>{rows}</View>
      )}
    </View>
  );
}

type PathTone = "player" | "optimal";

function PathStep({ index, isLast, reachedTarget, tone, word }: { index: number; isLast: boolean; reachedTarget: boolean; tone: PathTone; word: string }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withDelay(index * 55, withSpring(1, { damping: 18, stiffness: 220 }));
  }, [index, progress]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: 10 * (1 - progress.value) }, { scale: 0.9 + 0.1 * progress.value }],
  }));

  const marker = index === 0 ? "START" : isLast && reachedTarget ? "ZIEL" : String(index);

  return (
    <Animated.View style={[styles.step, style]}>
      <Text style={[styles.stepMarker, isLast && tone === "optimal" && styles.stepMarkerTarget]}>{marker}</Text>
      <View style={styles.tiles}>
        {Array.from(word.toLocaleUpperCase("de-DE")).map((letter, letterIndex) => (
          <View key={`${letter}-${letterIndex}`} style={[styles.tile, tone === "optimal" ? styles.tileOptimal : styles.tilePlayer]}>
            <Text style={[styles.tileLetter, tone === "optimal" && styles.tileLetterOptimal]}>{letter}</Text>
          </View>
        ))}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: tokens.space.xs,
    paddingTop: tokens.space.xs,
  },
  section: {
    gap: 5,
    paddingHorizontal: tokens.space.sm,
    paddingVertical: tokens.space.xs,
    borderRadius: tokens.radius.control,
    borderWidth: 1,
  },
  sectionPlayer: {
    borderColor: tokens.border.control,
    backgroundColor: tokens.surface.subdued,
  },
  sectionOptimal: {
    borderColor: "rgba(33, 166, 122, 0.32)",
    backgroundColor: "rgba(33, 166, 122, 0.08)",
  },
  sectionHeader: {
    alignItems: "baseline",
    flexDirection: "row",
    gap: tokens.space.xs,
    justifyContent: "space-between",
  },
  sectionLabel: {
    color: tokens.color.ink,
    fontFamily: tokens.font.ui.semibold,
    fontSize: 11,
    letterSpacing: 1.1,
    textTransform: "uppercase",
  },
  sectionMeta: {
    color: tokens.color.muted,
    flexShrink: 1,
    fontFamily: tokens.font.ui.medium,
    fontSize: 11,
    textAlign: "right",
  },
  pathScroll: {
    maxHeight: 132,
  },
  step: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
  },
  stepMarker: {
    color: tokens.color.muted,
    fontFamily: tokens.font.ui.semibold,
    fontSize: 9,
    letterSpacing: 0.6,
    textAlign: "right",
    width: 34,
  },
  stepMarkerTarget: {
    color: tokens.color.success,
  },
  tiles: {
    alignItems: "center",
    flexDirection: "row",
    gap: 3,
  },
  tile: {
    alignItems: "center",
    borderRadius: 5,
    height: 24,
    justifyContent: "center",
    width: 22,
  },
  tilePlayer: {
    backgroundColor: tokens.surface.raised,
    borderColor: tokens.border.subtle,
    borderWidth: 1,
  },
  tileOptimal: {
    backgroundColor: tokens.surface.raised,
    borderColor: "rgba(33, 166, 122, 0.4)",
    borderWidth: 1,
  },
  tileLetter: {
    color: tokens.color.ink,
    fontFamily: tokens.font.ui.semibold,
    fontSize: 12,
  },
  tileLetterOptimal: {
    color: tokens.semantic.correct,
  },
  arrow: {
    color: tokens.color.primaryDark,
    fontFamily: tokens.font.ui.semibold,
    fontSize: 11,
    lineHeight: 13,
    paddingLeft: 34,
    textAlign: "left",
  },
});
