import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { tokens } from "@/design/tokens";

type OnboardingModalProps = {
  onClose: () => void;
  onStart: () => void;
  visible: boolean;
};

const preview = [
  { letter: "R", color: tokens.semantic.eliminated },
  { letter: "A", color: tokens.semantic.correct },
  { letter: "T", color: tokens.semantic.correct },
  { letter: "E", color: tokens.semantic.partial },
  { letter: "N", color: tokens.semantic.eliminated },
];

function Action({ label, onPress, primary = false }: { label: string; onPress: () => void; primary?: boolean }) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const setPressed = (pressed: boolean) => {
    scale.value = withTiming(pressed ? 0.97 : 1, { duration: 120, reduceMotion: ReduceMotion.System });
  };

  return (
    <Animated.View style={[primary ? styles.primaryWrap : styles.secondaryWrap, animatedStyle]}>
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={primary ? styles.primary : styles.secondary}
      >
        <Text style={primary ? styles.primaryText : styles.secondaryText}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

export function OnboardingModal({ onClose, onStart, visible }: OnboardingModalProps) {
  return (
    <Modal animationType="none" onRequestClose={onClose} transparent visible={visible}>
      <Animated.View entering={FadeIn.duration(tokens.motion.quick)} exiting={FadeOut.duration(tokens.motion.quick)} style={styles.backdrop}>
        <ScrollView bounces={false} contentContainerStyle={styles.scrollContent}>
          <Animated.View entering={FadeIn.duration(tokens.motion.normal)} style={styles.card}>
            <Text style={styles.kicker}>Willkommen bei Wortkniff</Text>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.preview}>
              {preview.map(({ letter, color }, index) => (
                <Animated.View
                  entering={FadeIn.delay(index * 45).duration(200).easing(Easing.out(Easing.quad)).reduceMotion(ReduceMotion.System)}
                  key={letter}
                  style={[styles.tile, { backgroundColor: color }]}
                >
                  <Text style={styles.tileText}>{letter}</Text>
                </Animated.View>
              ))}
            </View>
            <View style={styles.copy}>
              <Text style={styles.title}>Ein Wort.{"\n"}Viele Möglichkeiten.</Text>
              <Text style={styles.body}>Entdecke jeden Tag neue Worträtsel. Deine ersten freien Runden sind bei vielen Spielen etwas leichter.</Text>
            </View>
            <View style={styles.actions}>
              <Action label="Worttreffer spielen" onPress={onStart} primary />
              <Action label="Später" onPress={onClose} />
            </View>
          </Animated.View>
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "center",
    padding: tokens.space.lg,
    backgroundColor: "rgba(23, 19, 13, 0.56)",
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingVertical: tokens.space.md,
  },
  card: {
    gap: tokens.space.lg,
    padding: tokens.space.lg,
    borderRadius: tokens.radius.surface,
    backgroundColor: tokens.color.card,
  },
  kicker: {
    color: tokens.color.primaryDark,
    ...tokens.typography.uiLabel,
    textTransform: "uppercase",
  },
  preview: {
    flexDirection: "row",
    gap: tokens.space.xs,
    alignSelf: "flex-start",
    maxWidth: "100%",
  },
  tile: {
    width: 44,
    height: 48,
    maxWidth: "18%",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: tokens.radius.tile,
  },
  tileText: {
    color: tokens.text.inverse,
    fontSize: tokens.type.h2,
    ...tokens.typography.gameLetter,
  },
  copy: {
    gap: tokens.space.sm,
  },
  title: {
    color: tokens.color.ink,
    fontFamily: tokens.font.ui.semibold,
    fontSize: tokens.type.h1,
    lineHeight: 36,
  },
  body: {
    color: tokens.color.muted,
    ...tokens.typography.uiBody,
  },
  actions: {
    gap: tokens.space.xs,
  },
  primaryWrap: {
    alignSelf: "stretch",
  },
  secondaryWrap: {
    alignSelf: "center",
  },
  primary: {
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: tokens.space.md,
    borderRadius: tokens.radius.control,
    backgroundColor: tokens.color.primary,
  },
  secondary: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: tokens.space.lg,
  },
  primaryText: {
    color: tokens.text.inverse,
    ...tokens.typography.uiControl,
    textAlign: "center",
  },
  secondaryText: {
    color: tokens.color.muted,
    ...tokens.typography.uiControl,
  },
});
