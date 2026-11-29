import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import { tokens } from "@/design/tokens";
import type { NewsConfig } from "@/news/current";

type NewsModalProps = {
  news: NewsConfig;
  onClose: () => void;
  visible: boolean;
};

export function NewsModal({ news, onClose, visible }: NewsModalProps) {
  return (
    <Modal animationType="none" onRequestClose={onClose} transparent visible={visible}>
      <Animated.View entering={FadeIn.duration(tokens.motion.quick)} exiting={FadeOut.duration(tokens.motion.quick)} style={styles.backdrop}>
        <Animated.View entering={FadeIn.duration(200)} style={styles.card}>
          <Text style={styles.kicker}>Update</Text>
          <Text style={styles.title}>{news.title}</Text>
          <Text style={styles.body}>{news.body}</Text>
          {news.bullets.length ? <View style={styles.list}>
            {news.bullets.map((item) => <Text key={item} style={styles.item}>• {item}</Text>)}
          </View> : null}
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.primary}>
            <Text style={styles.primaryText}>Alles klar</Text>
          </Pressable>
        </Animated.View>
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
  card: {
    gap: tokens.space.md,
    padding: tokens.space.lg,
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.62)",
    backgroundColor: tokens.color.card,
  },
  kicker: {
    alignSelf: "flex-start",
    paddingHorizontal: tokens.space.sm,
    paddingVertical: 5,
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.surface.chip,
    color: tokens.color.primaryDark,
    fontSize: tokens.type.small,
    fontFamily: tokens.font.ui.semibold,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  title: {
    color: tokens.color.ink,
    fontFamily: tokens.font.ui.semibold,
    fontSize: tokens.type.h2,
  },
  body: {
    color: tokens.color.muted,
    fontSize: tokens.type.body,
    fontFamily: tokens.font.ui.regular,
    lineHeight: 24,
  },
  list: {
    gap: tokens.space.xs,
    padding: tokens.space.md,
    borderRadius: tokens.radius.md,
    backgroundColor: "rgba(255,255,255,0.62)",
  },
  item: {
    color: tokens.color.ink,
    fontSize: 15,
    fontFamily: tokens.font.ui.medium,
    lineHeight: 21,
  },
  primary: {
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: tokens.radius.control,
    backgroundColor: tokens.color.primary,
  },
  primaryText: {
    color: "white",
    fontSize: tokens.type.body,
    fontFamily: tokens.font.ui.semibold,
  },
});
