import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { tokens } from "@/design/tokens";
import type { GameDefinition, GameStatus } from "@/games/types";
import { GamePreview } from "@/home/GamePreview";
import { gameMeta, HomeGameId } from "@/home/homeMeta";

type GameCardProps = {
  dailyKniffComplete: boolean;
  hasDailyKniff: boolean;
  inProgress: boolean;
  game: GameDefinition;
  onPress: () => void;
  status?: GameStatus;
};

export function GameCard({ dailyKniffComplete, game, hasDailyKniff, inProgress, onPress }: GameCardProps) {
  const gameId = game.id as HomeGameId;
  const meta = gameMeta[gameId];
  const showResume = inProgress;
  const showDailyChip = hasDailyKniff && !inProgress;
  const showDailySubtle = hasDailyKniff && inProgress;
  const pressed = useSharedValue(0);
  const pressStyle = useAnimatedStyle(() => ({ opacity: 1 - pressed.value * 0.12 }));

  return (
    <Animated.View style={pressStyle}>
      <Pressable
        accessibilityLabel={`${game.title} öffnen`}
        accessibilityRole="button"
        onPress={onPress}
        onPressIn={() => { pressed.value = withTiming(1, { duration: tokens.motion.quick }); }}
        onPressOut={() => { pressed.value = withTiming(0, { duration: tokens.motion.quick }); }}
        style={styles.card}
      >
        <View style={styles.cardHeader}>
          <View style={styles.titleRow}>
            <Text adjustsFontSizeToFit minimumFontScale={0.86} numberOfLines={1} style={styles.cardTitle}>{game.title}</Text>
            <View style={[styles.gameDot, { backgroundColor: meta.dot }]} />
          </View>
        </View>
        {showResume ? <Text style={styles.resumeBadge}>Weiterspielen</Text> : null}
        {showDailyChip ? (
          <Text style={[styles.dailyBadge, dailyKniffComplete && styles.dailyBadgeDone]}>
            {dailyKniffComplete ? "✓ Tageskniff" : "✦ Tageskniff"}
          </Text>
        ) : null}
        {showDailySubtle ? (
          <Text style={styles.dailySubtle}>{dailyKniffComplete ? "✓ Tageskniff" : "✦ Tageskniff"}</Text>
        ) : null}
        <Text style={styles.cardText}>{meta.description}</Text>
        <GamePreview color={meta.color} gameId={gameId} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: tokens.surface.raised,
    borderRadius: tokens.radius.surface,
    minHeight: 140,
    overflow: "visible",
    padding: 16,
    shadowColor: tokens.color.shadow,
    shadowOffset: { height: 5, width: 0 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 1,
  },
  cardHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    minWidth: 0,
  },
  titleRow: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 8,
    minWidth: 0,
  },
  cardTitle: {
    color: tokens.color.ink,
    fontFamily: tokens.font.ui.semibold,
    flexShrink: 1,
    fontSize: 20,
    letterSpacing: -0.7,
    lineHeight: 28,
    minWidth: 0,
    // Android: trailing glyph guard for custom-font measuring.
    paddingRight: 4,
  },
  gameDot: {
    borderRadius: 999,
    flexShrink: 0,
    height: 9,
    width: 9,
  },
  cardText: {
    color: tokens.semantic.secondaryText,
    fontSize: 14,
    fontFamily: tokens.font.ui.regular,
    marginTop: 4,
  },
  dailyBadge: {
    alignSelf: "flex-start",
    marginTop: tokens.space.xs,
    paddingHorizontal: tokens.space.sm,
    paddingVertical: 3,
    borderRadius: tokens.radius.badge,
    backgroundColor: tokens.surface.chip,
    color: tokens.color.primaryDark,
    fontSize: tokens.type.small,
    fontFamily: tokens.font.ui.semibold,
    // Android: trailing glyph guard for custom-font measuring (adds to paddingHorizontal).
    paddingRight: tokens.space.sm + 4,
  },
  dailyBadgeDone: {
    backgroundColor: "rgba(33, 166, 122, 0.14)",
    color: tokens.semantic.correct,
  },
  resumeBadge: {
    alignSelf: "flex-start",
    marginTop: tokens.space.xs,
    paddingHorizontal: tokens.space.sm,
    paddingVertical: 3,
    borderRadius: tokens.radius.badge,
    backgroundColor: tokens.surface.chip,
    color: tokens.color.primaryDark,
    fontSize: tokens.type.small,
    fontFamily: tokens.font.ui.semibold,
    // Android: trailing glyph guard for custom-font measuring (adds to paddingHorizontal).
    paddingRight: tokens.space.sm + 4,
  },
  dailySubtle: {
    alignSelf: "flex-start",
    marginTop: tokens.space.xs,
    color: tokens.semantic.secondaryText,
    fontSize: tokens.type.small,
    fontFamily: tokens.font.ui.medium,
    // Android: trailing glyph guard for custom-font measuring.
    paddingRight: 4,
  },
});
