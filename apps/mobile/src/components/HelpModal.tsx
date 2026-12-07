import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";

import { HeaderActionButton } from "@/components/AppHeader";
import { tokens } from "@/design/tokens";

type HelpParagraph = string | { readonly example: string; readonly shapes?: readonly string[]; readonly letters?: readonly string[] } | { readonly hint: string } | { readonly legend: "tiles" | "code" } | { readonly codeExample: { readonly answer: string; readonly guess: string; readonly exact: number; readonly misplaced: number; readonly absent: number } };

type HelpModalProps = {
  title: string;
  paragraphs: readonly HelpParagraph[];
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
              if ("codeExample" in paragraph) {
                const { answer, guess, exact, misplaced, absent } = paragraph.codeExample;
                return (
                  <View key={guess} style={styles.example}>
                    <Text style={styles.exampleLabel}>Beispiel</Text>
                    <Text style={styles.exampleText}>Lösung: {answer}</Text>
                    <View accessible accessibilityLabel={`Versuch ${guess}. ${exact} grün, ${misplaced} gelb, ${absent} rot.`} style={styles.codeRow}>
                      <View style={styles.codeLetters}>
                        {Array.from(guess).map((letter, index) => (
                          <View key={index} style={styles.codeLetterTile}><Text style={styles.codeLetter}>{letter}</Text></View>
                        ))}
                      </View>
                      <View style={styles.codeFeedback}>
                        {[{ value: exact, color: tokens.semantic.correct }, { value: misplaced, color: tokens.semantic.partial }, { value: absent, color: tokens.semantic.wrong }].map(({ value, color }, index) => (
                          <View key={index} style={[styles.codeFeedbackBox, { backgroundColor: color }]}><Text style={styles.codeFeedbackText}>{value}</Text></View>
                        ))}
                      </View>
                    </View>
                    <Text style={styles.exampleText}>A und T stehen richtig, E steht woanders. R und N sind nicht enthalten.</Text>
                  </View>
                );
              }
              if ("example" in paragraph) return (
                <View key={paragraph.example} style={styles.example}>
                  <Text style={styles.exampleLabel}>Beispiel</Text>
                  <Text style={styles.exampleText}>{paragraph.example}</Text>
                  {paragraph.shapes && paragraph.letters && (
                    <View accessibilityLabel={`Formen: ${paragraph.shapes.join(" ")}. Buchstaben: ${paragraph.letters.join(" ")}`} style={styles.shapeRow}>
                      {paragraph.shapes.map((shape, index) => (
                        <View key={index} style={styles.shapeColumn}>
                          <Text style={styles.shape}>{shape}</Text>
                          <Text style={styles.shapeLetter}>{paragraph.letters?.[index]}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              );
              if ("legend" in paragraph) return (
                <View key={paragraph.legend}>
                  <Text style={styles.body}><Text style={styles.green}>Grün:</Text> richtige Stelle.</Text>
                  <Text style={styles.body}><Text style={styles.yellow}>Gelb:</Text> im Wort, aber an einer anderen Stelle.</Text>
                  <Text style={styles.body}>
                    <Text style={paragraph.legend === "code" ? styles.red : styles.gray}>{paragraph.legend === "code" ? "Rot:" : "Grau:"}</Text> kein Treffer.
                  </Text>
                </View>
              );
              return (
                <View key={paragraph.hint} style={styles.hint}>
                  <Ionicons name="bulb" size={18} color={tokens.color.warning} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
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
  codeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.space.xs,
    marginVertical: tokens.space.xs,
  },
  codeLetters: {
    flex: 1,
    flexDirection: "row",
    gap: 3,
  },
  codeLetterTile: {
    flex: 1,
    minWidth: 0,
    minHeight: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: tokens.radius.sm,
    borderWidth: 2,
    borderColor: tokens.color.line,
    backgroundColor: tokens.surface.control,
  },
  codeLetter: {
    color: tokens.color.ink,
    fontSize: 18,
    ...tokens.typography.gameLetter,
  },
  codeFeedback: {
    flexDirection: "row",
    gap: 4,
  },
  codeFeedbackBox: {
    width: 24,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 6,
  },
  codeFeedbackText: {
    color: tokens.text.inverse,
    fontSize: tokens.type.small,
    fontWeight: "900",
  },
  shapeRow: {
    flexDirection: "row",
    gap: tokens.space.xs,
    marginTop: tokens.space.xs,
  },
  shapeColumn: {
    width: 36,
    alignItems: "center",
  },
  shape: {
    color: tokens.color.primaryDark,
    fontSize: tokens.type.h2,
  },
  shapeLetter: {
    color: tokens.color.ink,
    ...tokens.typography.uiControl,
  },
  green: { color: tokens.palette.success[700], fontFamily: tokens.font.ui.semibold },
  yellow: { color: tokens.palette.warning[700], fontFamily: tokens.font.ui.semibold },
  red: { color: tokens.palette.danger[700], fontFamily: tokens.font.ui.semibold },
  gray: { color: tokens.color.eliminated, fontFamily: tokens.font.ui.semibold },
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
