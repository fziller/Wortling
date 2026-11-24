import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";

import { createWorttrefferState, submitWorttrefferGuess } from "@/games/worttreffer/engine-core";
import type { WorttrefferPuzzle, WorttrefferTileMark } from "@/games/worttreffer/types";
import { guessWords } from "../words";

const allowed = new Set(guessWords);
const answers = ["apfel", "blume", "farbe", "katze", "licht", "regen", "sonne", "traum", "wolke", "zebra"];
const colors: Record<WorttrefferTileMark, string> = { correct: "#5a9a6b", present: "#d1a83f", absent: "#87909b" };

function newPuzzle(): WorttrefferPuzzle {
  return { id: String(Date.now()), version: 1, answer: answers[Math.floor(Math.random() * answers.length)], wordLength: 5, maxAttempts: 6 };
}

export default function WebPrototype() {
  const [puzzle, setPuzzle] = useState(newPuzzle);
  const [game, setGame] = useState(() => createWorttrefferState(puzzle));
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState("");

  function submit() {
    if (game.status !== "playing") return;
    const result = submitWorttrefferGuess(puzzle, game, draft, allowed);
    if (!result.ok) {
      setMessage(result.reason);
      return;
    }
    setGame(result.state);
    setDraft("");
    setMessage(result.state.status === "won" ? "Stark, du hast das Wort gefunden!" : result.state.status === "lost" ? `Das Wort war ${puzzle.answer.toUpperCase()}.` : "");
  }

  function reset() {
    const next = newPuzzle();
    setPuzzle(next);
    setGame(createWorttrefferState(next));
    setDraft("");
    setMessage("");
  }

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.brand}>wortkniff<Text style={{ color: "#f26b39" }}>.</Text></Text>
          <Text style={styles.tag}>WEB-PROTOTYP</Text>
        </View>
        <Text style={styles.eyebrow}>DEIN WORTSPIEL FÜR ZWISCHENDURCH</Text>
        <Text style={styles.title}>Worttreffer</Text>
        <Text style={styles.subtitle}>Finde das gesuchte Wort in sechs Versuchen.</Text>
        <View style={styles.board} accessibilityLabel="Spielfeld">
          {Array.from({ length: 6 }, (_, row) => {
            const guess = game.guesses[row];
            const value = guess?.value.toLocaleUpperCase("de-DE") ?? (row === game.guesses.length && game.status === "playing" ? draft.toLocaleUpperCase("de-DE") : "");
            return <View style={styles.boardRow} key={row}>
              {Array.from({ length: 5 }, (_, column) => {
                const mark = guess?.marks[column];
                return <Animated.View layout={LinearTransition.duration(180)} key={column} style={[styles.tile, mark && { backgroundColor: colors[mark], borderColor: colors[mark] }, !mark && value[column] ? styles.filled : null]}>
                  <Text style={[styles.tileText, mark && styles.markedText]}>{value[column] ?? ""}</Text>
                </Animated.View>;
              })}
            </View>;
          })}
        </View>
        <Text accessibilityLiveRegion="polite" style={styles.message}>{message || " "}</Text>
        {game.status === "playing" && <View style={styles.inputRow}>
          <TextInput
            accessibilityLabel="Dein Wort"
            placeholder="Dein Wort"
            value={draft}
            onChangeText={(value) => { setDraft(value); setMessage(""); }}
            onSubmitEditing={submit}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={5}
            returnKeyType="go"
            style={styles.input}
          />
          <Pressable accessibilityRole="button" onPress={submit} style={({ pressed }) => [styles.submit, pressed && { opacity: 0.7 }]}>
            <Text style={styles.resetText}>Prüfen</Text>
          </Pressable>
        </View>}
        {game.status !== "playing" && <Animated.View entering={FadeIn.duration(200)}><Pressable accessibilityRole="button" onPress={reset} style={styles.reset}><Text style={styles.resetText}>Nochmal spielen</Text></Pressable></Animated.View>}
        <Text style={styles.footer}>Ein kleiner Test · Nur eine Auswahl an Wörtern · Kein Spielstand wird gespeichert</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, alignItems: "center", backgroundColor: "#f8f5ef", paddingHorizontal: 16, paddingBottom: 30 },
  container: { width: "100%", maxWidth: 500, alignItems: "center" },
  header: { width: "100%", flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 24, marginBottom: 28 },
  brand: { fontSize: 25, fontWeight: "800", color: "#233044", letterSpacing: -1 },
  tag: { fontSize: 10, fontWeight: "700", letterSpacing: 1, color: "#9b8579" },
  eyebrow: { fontSize: 10, fontWeight: "700", letterSpacing: 1.4, color: "#d56942", textAlign: "center" },
  title: { marginTop: 8, fontSize: 38, fontWeight: "800", letterSpacing: -1.5, color: "#233044" },
  subtitle: { marginTop: 7, fontSize: 15, textAlign: "center", color: "#68717b" },
  board: { gap: 7, marginTop: 28 },
  boardRow: { flexDirection: "row", gap: 7 },
  tile: { width: 52, height: 52, borderWidth: 2, borderColor: "#e4ded5", borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "#fffdf9" },
  filled: { borderColor: "#a8a7a2" },
  tileText: { fontSize: 24, fontWeight: "800", color: "#233044" },
  markedText: { color: "#fff" },
  message: { minHeight: 24, marginTop: 16, fontSize: 14, fontWeight: "600", color: "#b05a3d", textAlign: "center" },
  inputRow: { flexDirection: "row", width: "100%", maxWidth: 320, gap: 8, marginTop: 8 },
  input: { flex: 1, minHeight: 48, paddingHorizontal: 14, borderWidth: 2, borderColor: "#d5d0c8", borderRadius: 10, backgroundColor: "#fffdf9", color: "#233044", fontSize: 18 },
  submit: { minHeight: 48, justifyContent: "center", paddingHorizontal: 20, borderRadius: 10, backgroundColor: "#ee6b3b" },
  reset: { marginTop: 20, paddingVertical: 13, paddingHorizontal: 24, borderRadius: 12, backgroundColor: "#ee6b3b" },
  resetText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  footer: { marginTop: 28, fontSize: 12, color: "#91928f", textAlign: "center" },
});
