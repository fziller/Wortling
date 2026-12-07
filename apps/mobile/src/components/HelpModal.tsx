import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";

import { HeaderActionButton } from "@/components/AppHeader";
import { tokens } from "@/design/tokens";

type HelpModalProps = {
  title: string;
  paragraphs: readonly (string | { readonly example: string } | { readonly hint: string })[];
  visible: boolean;
  onClose: () => void;
};

export function HelpButton({ onPress }: { onPress: () => void }) {
  return <HeaderActionButton accessibilityLabel="Hilfe öffnen" icon="help-circle" onPress={onPress} />;
}

export function HelpModal({ title, paragraphs, visible, onClose }: HelpModalProps) {
  return (
    <Modal animationType="none" onRequestClose={onClose} transparent visible={visible}>
      <Animated.View entering={FadeIn.duration(tokens.motion.quick)} style={styles.backdrop}>
        <Animated.View entering={FadeInDown.duration(tokens.motion.quick).withInitialValues({ transform: [{ translateY: 10 }] })} style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          <ScrollView style={styles.content} contentContainerStyle={styles.paragraphs}>
            {paragraphs.map((paragraph) => {
              if (typeof paragraph === "string") return <Text key={paragraph} style={styles.body}>{paragraph}</Text>;
              if ("example" in paragraph) return (
                <View key={paragraph.example} style={styles.example}>
                  <Text style={styles.exampleLabel}>Beispiel</Text>
                  <Text style={styles.exampleText}>{paragraph.example}</Text>
                </View>
              );
              return (
                <View key={paragraph.hint} style={styles.hint}>
                  <Ionicons name="bulb-outline" size={18} color={tokens.color.muted} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
                  <Text style={styles.hintText}><Text style={styles.hintLabel}>Hinweis: </Text>{paragraph.hint}</Text>
                </View>
              );
            })}
          </ScrollView>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeText}>Alles klar</Text>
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
    backgroundColor: "rgba(23, 19, 13, 0.42)"
  },
  card: {
    gap: tokens.space.md,
    maxHeight: "90%",
    padding: tokens.space.lg,
    borderRadius: tokens.radius.surface,
    backgroundColor: tokens.surface.raised,
  },
  content: {
    flexShrink: 1,
  },
  paragraphs: {
    gap: tokens.space.md,
  },
  title: {
    color: tokens.color.ink,
    fontSize: tokens.type.h1,
    fontFamily: tokens.font.ui.semibold,
  },
  body: {
    color: tokens.color.muted,
    ...tokens.typography.uiBody,
  },
  example: {
    gap: tokens.space.xs,
    padding: tokens.space.md,
    borderRadius: tokens.radius.control,
    backgroundColor: tokens.surface.subdued,
  },
  exampleLabel: {
    color: tokens.color.primaryDark,
    ...tokens.typography.uiLabel,
  },
  exampleText: {
    color: tokens.color.ink,
    ...tokens.typography.uiBody,
  },
  hint: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: tokens.space.sm,
  },
  hintText: {
    flex: 1,
    color: tokens.color.muted,
    ...tokens.typography.uiBody,
  },
  hintLabel: {
    fontFamily: tokens.font.ui.semibold,
  },
  closeButton: {
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    marginTop: tokens.space.sm,
    borderRadius: tokens.radius.control,
    backgroundColor: tokens.color.primary
  },
  closeText: {
    color: "white",
    ...tokens.typography.uiControl,
    fontFamily: tokens.font.ui.semibold,
  }
});
