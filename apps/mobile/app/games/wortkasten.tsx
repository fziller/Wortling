import { useRouter } from "expo-router";
import { usePostHog } from "posthog-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";

import { captureEvent } from "@/analytics/events";
import { useGameStarted } from "@/analytics/useGameStarted";
import { ConfirmModal } from "@/components/ConfirmModal";
import { GameResultModal } from "@/components/GameResultModal";
import { GameScreenFrame } from "@/components/GameScreenFrame";
import { HelpModal } from "@/components/HelpModal";
import { SmallGameAction } from "@/components/SmallGameAction";
import { getBerlinDateKey } from "@/daily/date";
import { tokens } from "@/design/tokens";
import { gameHelp } from "@/games/help";
import { buildSimpleShareText } from "@/games/share/grid";
import { useFirstGameHelp } from "@/games/useFirstGameHelp";
import { createNextWortkastenGame, restoreWortkastenPuzzle } from "@/games/wortkasten/daily";
import { applyHint, coveredLetters, createWortkastenState, revealWortkasten, submitWortkasten } from "@/games/wortkasten/engine";
import type { WortkastenState } from "@/games/wortkasten/types";
import { useActiveTimer } from "@/hooks/useActiveTimer";
import { getHintPolicy, requestAdHint } from "@/hints/policy";
import { useHintWallet } from "@/hints/useHintWallet";
import { isStartedProgress, loadProgress, mergeCompletedStatus, saveProgress, type StoredProgress } from "@/storage/progress";
import { useGameRecorder } from "@/stats/recorder";

const GAME_ID = "wortkasten";
type WortkastenGame = ReturnType<typeof createNextWortkastenGame>;

export default function WortkastenScreen() {
  const router = useRouter();
  const posthog = usePostHog();
  const today = getBerlinDateKey();
  const stats = useGameRecorder();
  const hintWallet = useHintWallet();
  const hintPolicy = getHintPolicy();
  const completedAtRef = useRef<string | undefined>(undefined);
  const completedStatusRef = useRef<StoredProgress["status"]>(undefined);
  const [game, setGame] = useState<WortkastenGame>(() => createNextWortkastenGame(undefined, today));
  const [state, setState] = useState<WortkastenState>(game.state);
  const [input, setInput] = useState("");
  const [message, setMessage] = useState("");
  const [progressLoaded, setProgressLoaded] = useState(false);
  const [revealVisible, setRevealVisible] = useState(false);
  const [resultVisible, setResultVisible] = useState(false);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const { puzzle, dateKey } = game;
  const trackGameStarted = useGameStarted(posthog, GAME_ID, dateKey);
  const help = useFirstGameHelp({
    enabled: progressLoaded && state.status === "playing",
    gameId: GAME_ID,
    onAutomaticOpen: () => captureEvent(posthog, "help_opened", { gameId: GAME_ID, dateKey, source: "automatic" }),
  });
  const { elapsedSeconds, reset: resetTimer } = useActiveTimer(state.status === "playing", finishedAt);
  const usedLetters = useMemo(() => new Set(state.chain.flatMap((word) => Array.from(word))), [state.chain]);
  const progress = coveredLetters(puzzle, state.chain);
  const hintDisabled = state.status !== "playing" || (hintPolicy !== "ads" && !hintWallet.canConsume);
  const hintLabel = hintPolicy === "ads" ? "💡 Hinweis (Werbung)" : `💡 Hinweis (${hintWallet.wallet.balance}/3)`;

  useEffect(() => { captureEvent(posthog, "screen_viewed", { screen: GAME_ID, params: { dateKey } }); }, [dateKey, posthog]);

  useEffect(() => {
    loadProgress<WortkastenState>(GAME_ID, today).then((progress) => {
      completedAtRef.current = progress?.completedAt;
      completedStatusRef.current = progress?.completedStatus;
      const restoredPuzzle = restoreWortkastenPuzzle(progress?.puzzle);
      if (isStartedProgress(progress) && restoredPuzzle && progress.state.puzzleId === restoredPuzzle.id) {
        const restoredState = progress.state as WortkastenState & { input?: string };
        setGame({ dateKey: progress.dateKey, puzzle: restoredPuzzle, state: restoredState });
        setState(restoredState);
        setInput(restoredState.input ?? "");
        setFinishedAt(progress.completedAt ? Date.parse(progress.completedAt) : null);
        setResultVisible(progress.status !== "playing");
      }
      setProgressLoaded(true);
    });
  }, [today]);

  useEffect(() => {
    if (!progressLoaded) return;
    const completedAt = state.status !== "playing" ? (state.completedAt ?? new Date().toISOString()) : completedAtRef.current;
    const completedStatus = mergeCompletedStatus(completedStatusRef.current, state.status !== "playing" ? state.status : undefined);
    completedAtRef.current = completedAt;
    completedStatusRef.current = completedStatus;
    saveProgress({ gameId: GAME_ID, dateKey, puzzle, puzzleId: puzzle.id, puzzleVersion: puzzle.version, status: state.status, completedStatus, completedAt, state: { ...state, input, completedAt } });
  }, [dateKey, input, progressLoaded, puzzle, state]);

  function startStats() {
    trackGameStarted(puzzle.id);
    stats.start({ gameId: GAME_ID, playDate: dateKey, puzzleId: puzzle.id, gameVersion: puzzle.version, wordLength: 12, difficulty: puzzle.difficulty });
  }

  function addLetter(letter: string) {
    if (state.status === "playing") setInput((value) => value + letter);
  }

  function backspace() { setInput((value) => Array.from(value).slice(0, -1).join("")); }

  function finish(outcome: "won" | "revealed", next: WortkastenState) {
    stats.finish(outcome);
    setFinishedAt(Date.now());
    setResultVisible(true);
    captureEvent(posthog, "game_completed", { gameId: GAME_ID, dateKey, durationMs: elapsedSeconds * 1000, attempts: next.chain.length, outcome, success: outcome === "won" });
  }

  function submit() {
    if (!input) return;
    startStats();
    const result = submitWortkasten(puzzle, state, input);
    if (!result.ok) {
      stats.recordRejectedGuess(result.reason, input, { difficulty: puzzle.difficulty, moves: state.chain.length });
      setMessage(result.reason);
      return;
    }
    stats.recordAcceptedGuess(result.word, { difficulty: puzzle.difficulty, moves: result.state.chain.length, usedLetterCount: result.covered });
    setState(result.state); setInput(""); setMessage(`${result.covered}/12 Buchstaben genutzt.`);
    if (result.won) {
      hintWallet.onWin().then((granted) => { if (granted) setMessage("Kasten geknackt. Hinweis erhalten! 💡"); });
      finish("won", result.state);
    }
  }

  async function useHint() {
    const next = applyHint(puzzle, state);
    if (next === state) return setMessage("Für diese Kette ist gerade kein Hinweis verfügbar.");
    startStats();
    let source = "earned";
    if (hintPolicy === "ads") {
      if (!await requestAdHint()) {
        captureEvent(posthog, "hint_unavailable", { gameId: GAME_ID, dateKey, reason: "ad_unavailable" });
        return setMessage("Werbung gerade nicht verfügbar.");
      }
      source = "ad";
    } else if (!await hintWallet.tryConsume()) return setMessage("Keine Hinweise verfügbar.");
    const word = next.chain[next.chain.length - 1]!;
    stats.recordHint({ source, wordLength: word.length, moves: next.chain.length });
    captureEvent(posthog, "hint_used", { gameId: GAME_ID, dateKey, source });
    setState(next); setMessage(`Hinweis: ${word.toLocaleUpperCase("de-DE")}`);
    if (next.status === "won") finish("won", next);
  }

  function reveal() {
    startStats();
    const next = revealWortkasten(puzzle, state);
    stats.finish("revealed");
    captureEvent(posthog, "solution_revealed", { gameId: GAME_ID, dateKey, attempts: state.chain.length });
    setState(next); setInput(""); setRevealVisible(false); setMessage("Runde aufgedeckt."); finish("revealed", next);
  }

  function nextGame() {
    const next = createNextWortkastenGame(puzzle.id, today);
    setGame(next); setState(next.state); setInput(""); setMessage(""); setResultVisible(false); setFinishedAt(null); resetTimer();
  }

  function goBack() {
    if (state.status === "playing" && state.chain.length) captureEvent(posthog, "game_abandoned", { gameId: GAME_ID, dateKey, attempts: state.chain.length });
    if (router.canGoBack()) router.back(); else router.replace("/");
  }

  return <GameScreenFrame
    actions={state.status === "playing" ? <View style={styles.actionRow}><SmallGameAction disabled={hintDisabled} label={hintLabel} onPress={useHint} /><SmallGameAction label="Lösung anzeigen" onPress={() => setRevealVisible(true)} variant="reveal" /></View> : null}
    keyboard={{ disabled: state.status !== "playing", onBackspace: backspace, onLetter: addLetter, onSubmit: submit, submitDisabled: !input }}
    onBack={goBack}
    onHelp={() => { captureEvent(posthog, "help_opened", { gameId: GAME_ID, dateKey, source: "manual" }); help.open(); }}
    progressLabel={`${progress}/12 Buchstaben`}
    title="Wortkasten"
  >
    <View style={styles.wrap}>
      <View style={styles.board}>
        {puzzle.sides.map((side, sideIndex) => <View key={sideIndex} style={[styles.side, sideStyles[sideIndex]]}>{side.map((letter) => <BoardLetter key={letter} letter={letter} used={usedLetters.has(letter)} />)}</View>)}
      </View>
      <Text style={styles.rule}>Verbinde Wörter. Zwei Buchstaben derselben Kante dürfen nie direkt folgen.</Text>
      <View style={styles.input}><Text style={[styles.inputText, !input && styles.inputPlaceholder]}>{input ? input.toLocaleUpperCase("de-DE") : "Wort eingeben"}</Text></View>
      <Text style={styles.message}>{message || (state.chain.length ? "Das nächste Wort beginnt mit dem letzten Buchstaben davor." : "Nutze alle zwölf Buchstaben.")}</Text>
      <View style={styles.chain}>{state.chain.length ? state.chain.map((word) => <Text key={word} style={styles.word}>{word.toLocaleUpperCase("de-DE")}</Text>) : <Text style={styles.empty}>Deine Wortkette erscheint hier.</Text>}</View>
    </View>
    <ConfirmModal confirmLabel="Lösung zeigen" message="Die Runde zählt nicht als geschafft." onCancel={() => setRevealVisible(false)} onConfirm={reveal} title="Lösung anzeigen?" visible={revealVisible} />
    <GameResultModal actionLabel="Neuer Kasten" dateKey={dateKey} durationMs={elapsedSeconds * 1000} gameId={GAME_ID} message={state.status === "won" ? `Geschafft in ${state.chain.length} Wörtern. Optimum: ${puzzle.minimumMoves}.` : `Eine mögliche Lösung beginnt mit ${puzzle.solutionWords[0]?.toLocaleUpperCase("de-DE")}.`} onFeedback={(rating) => captureEvent(posthog, "game_feedback_submitted", { gameId: GAME_ID, dateKey, rating, outcome: state.status })} onHome={() => router.replace("/")} onNext={nextGame} onShare={() => captureEvent(posthog, "result_shared", { gameId: GAME_ID, dateKey, scope: "game", outcome: state.status })} onViewed={() => captureEvent(posthog, "result_viewed", { gameId: GAME_ID, dateKey, scope: "game", outcome: state.status, success: state.status === "won" })} outcome={state.status === "playing" ? undefined : state.status} shareText={buildSimpleShareText("Wortkasten", dateKey, state.status, `${state.chain.length} Wörter · ${progress}/12 Buchstaben`)} stats={[{ label: "Wörter", value: state.chain.length }, { label: "Minimum", value: puzzle.minimumMoves }, { label: "Zeit", value: `${elapsedSeconds} Sek.` }]} success={state.status === "won"} title={state.status === "won" ? "Kasten geknackt!" : "Aufgedeckt."} visible={resultVisible && state.status !== "playing"} />
    <HelpModal {...gameHelp.wortkasten} onClose={help.close} visible={help.visible} />
  </GameScreenFrame>;
}

function BoardLetter({ letter, used }: { letter: string; used: boolean }) {
  const progress = useSharedValue(used ? 1 : 0);
  useEffect(() => { progress.value = withSpring(used ? 1 : 0, { damping: 18, stiffness: 220 }); }, [progress, used]);
  const style = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(progress.value, [0, 1], [tokens.surface.tile, tokens.color.success]), transform: [{ scale: 1 + progress.value * 0.06 }] }));
  return <Animated.View style={[styles.letter, style]}><Text style={styles.letterText}>{letter.toLocaleUpperCase("de-DE")}</Text></Animated.View>;
}

const styles = StyleSheet.create({
  wrap: { flex: 1, gap: tokens.space.sm }, actionRow: { flexDirection: "row", flexWrap: "wrap", gap: tokens.space.sm, justifyContent: "center" }, board: { alignSelf: "center", height: 226, marginTop: tokens.space.xs, width: 260 }, side: { flexDirection: "row", gap: 8, position: "absolute" }, top: { left: 39, top: 0 }, right: { flexDirection: "column", right: 0, top: 39 }, bottom: { bottom: 0, flexDirection: "row-reverse", left: 39 }, left: { flexDirection: "column-reverse", left: 0, top: 39 }, letter: { alignItems: "center", borderRadius: tokens.radius.tile, height: 54, justifyContent: "center", width: 54 }, letterText: { color: tokens.color.ink, fontFamily: tokens.font.ui.semibold, fontSize: 25 }, rule: { color: tokens.color.muted, fontFamily: tokens.font.ui.medium, fontSize: 13, lineHeight: 18, textAlign: "center" }, input: { alignItems: "center", minHeight: 40, justifyContent: "center" }, inputText: { color: tokens.color.ink, fontFamily: tokens.font.ui.semibold, fontSize: 24, letterSpacing: 2 }, inputPlaceholder: { color: tokens.color.muted, fontSize: 18, letterSpacing: 0 }, message: { color: tokens.color.muted, fontFamily: tokens.font.ui.medium, minHeight: 18, textAlign: "center" }, chain: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 7, justifyContent: "center", paddingTop: tokens.space.xs }, word: { backgroundColor: tokens.surface.control, borderRadius: tokens.radius.control, color: tokens.color.ink, fontFamily: tokens.font.ui.semibold, paddingHorizontal: 9, paddingVertical: 6 }, empty: { color: tokens.color.muted, fontFamily: tokens.font.ui.regular, paddingTop: tokens.space.sm },
});

const sideStyles = [styles.top, styles.right, styles.bottom, styles.left] as const;
