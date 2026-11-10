import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut, LinearTransition, ReduceMotion } from "react-native-reanimated";

import { tokens } from "@/design/tokens";
import type { NewsConfig } from "./current";

type Props = { news: NewsConfig; onDismiss: () => void; onOpen: () => void };

export const newsLayout = LinearTransition.duration(220).reduceMotion(ReduceMotion.System);

export function NewsBanner({ news, onDismiss, onOpen }: Props) {
  return (
    <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(200)} style={styles.wrap}>
      <View style={styles.card}>
        <Text style={styles.badge}>NEU</Text>
        <View style={styles.content}>
          <Text style={styles.title}>{news.title}</Text>
          <Text style={styles.body}>{news.summary}</Text>
          <Pressable accessibilityRole="button" onPress={onOpen} hitSlop={8}>
            <Text style={styles.link}>Mehr erfahren →</Text>
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Neuigkeit ausblenden" onPress={onDismiss} hitSlop={8} style={styles.close}>
          <Text style={styles.closeText}>×</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingBottom: tokens.space.lg },
  card: { flexDirection: "row", alignItems: "flex-start", gap: tokens.space.sm, padding: tokens.space.md, borderRadius: tokens.radius.md, borderWidth: 1, borderColor: tokens.border.strong, backgroundColor: tokens.surface.card },
  badge: { overflow: "hidden", color: tokens.color.primaryDark, backgroundColor: tokens.palette.primary[100], borderRadius: tokens.radius.pill, paddingHorizontal: tokens.space.sm, paddingVertical: 3, fontFamily: tokens.font.ui.semibold, fontSize: tokens.type.small },
  content: { flex: 1, gap: 4 },
  title: { color: tokens.color.ink, fontFamily: tokens.font.ui.semibold, fontSize: 16 },
  body: { color: tokens.color.muted, fontFamily: tokens.font.ui.regular, fontSize: 14, lineHeight: 20 },
  link: { color: tokens.color.primaryDark, fontFamily: tokens.font.ui.semibold, fontSize: 14, paddingVertical: 4 },
  close: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center", marginRight: -tokens.space.sm, marginTop: -tokens.space.sm },
  closeText: { color: tokens.color.muted, fontSize: 24 },
});
