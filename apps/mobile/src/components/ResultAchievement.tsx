import { StyleSheet, Text } from "react-native";
import Animated, { FadeInDown, ReduceMotion } from "react-native-reanimated";

import { tokens } from "@/design/tokens";
import type { PersonalBest } from "@/stats/personalBest";

export function ResultAchievement({ achievement, personalBest }: { achievement?: string | null; personalBest?: PersonalBest | null }) {
  if (!achievement && !personalBest) return null;
  const errors = personalBest?.gameId === "anagramm" || personalBest?.gameId === "galgenwort";
  const unit = errors ? "Fehler" : personalBest?.value === 1 ? "Versuch" : "Versuche";

  return (
    <Animated.View entering={FadeInDown.delay(180).duration(220).reduceMotion(ReduceMotion.System)} style={styles.card} accessibilityRole="summary">
      <Text style={styles.label}>✦ {personalBest ? "NEUE BESTLEISTUNG" : "ERFOLG FREIGESCHALTET"}</Text>
      <Text style={styles.detail}>
        {personalBest ? <><Text style={styles.value}>{personalBest.value} {unit}</Text> · bisher {personalBest.previous}</> : achievement}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: "stretch", alignItems: "center", gap: 4, paddingVertical: tokens.space.sm, paddingHorizontal: tokens.space.md, borderRadius: tokens.radius.md, borderWidth: 1, borderColor: tokens.border.strong, backgroundColor: tokens.palette.primary[50] },
  label: { color: tokens.color.primaryDark, fontFamily: tokens.font.ui.semibold, fontSize: tokens.type.small, letterSpacing: 0.5, textAlign: "center" },
  detail: { color: tokens.color.muted, fontFamily: tokens.font.ui.regular, fontSize: 16, textAlign: "center" },
  value: { color: tokens.color.ink, fontFamily: tokens.font.ui.semibold },
});
