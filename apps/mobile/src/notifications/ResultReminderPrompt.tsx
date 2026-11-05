import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { usePostHog } from "posthog-react-native";

import { captureEvent } from "@/analytics/events";
import { tokens } from "@/design/tokens";
import { enableResultReminder } from "@/notifications/resultReminder";

export function ResultReminderPrompt({ onDismiss }: { onDismiss: () => void }) {
  const posthog = usePostHog();
  const [busy, setBusy] = useState(false);

  async function activate() {
    if (busy) return;
    setBusy(true);
    captureEvent(posthog, "notification_reminder_prompt_responded", { response: "accepted" });
    try {
      const granted = await enableResultReminder();
      captureEvent(posthog, "notification_permission_result", { granted, source: "first_result" });
      if (granted) captureEvent(posthog, "settings_changed", { key: "daily_reminder", value: "true" });
    } catch {
      // A failed permission request must not block the result.
    } finally {
      onDismiss();
    }
  }

  function dismiss() {
    captureEvent(posthog, "notification_reminder_prompt_responded", { response: "declined" });
    onDismiss();
  }

  return (
    <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(180)} style={styles.prompt}>
      <Text style={styles.title}>Morgen wieder rätseln?</Text>
      <Text style={styles.body}>Lass dich täglich an deine Tageskniffe erinnern. Die Uhrzeit kannst du in den Einstellungen ändern.</Text>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => void activate()} style={styles.primary}>
          <Text style={styles.primaryText}>Erinnerung aktivieren</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={dismiss} style={styles.secondary}>
          <Text style={styles.secondaryText}>Nicht jetzt</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  prompt: { gap: tokens.space.xs, padding: tokens.space.md, borderRadius: tokens.radius.control, backgroundColor: tokens.surface.subdued },
  title: { color: tokens.color.ink, fontFamily: tokens.font.ui.semibold, fontSize: 16 },
  body: { color: tokens.color.muted, fontFamily: tokens.font.ui.regular, fontSize: 13, lineHeight: 18 },
  actions: { gap: tokens.space.xs, marginTop: tokens.space.xs },
  primary: { minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: tokens.radius.control, backgroundColor: tokens.color.primary },
  primaryText: { color: tokens.text.inverse, fontFamily: tokens.font.ui.semibold, fontSize: 14 },
  secondary: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  secondaryText: { color: tokens.color.muted, fontFamily: tokens.font.ui.semibold, fontSize: 14 },
});
