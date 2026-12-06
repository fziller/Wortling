import { useRouter } from "expo-router";
import { usePostHog } from "posthog-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from "react-native-reanimated";

import { captureEvent } from "@/analytics/events";
import { useGameStarted } from "@/analytics/useGameStarted";
import { useGameAnalyticsProgress } from "@/analytics/useGameAnalyticsProgress";
import { ConfirmModal } from "@/components/ConfirmModal";
import { GameResultModal } from "@/components/GameResultModal";
import { GameScreenFrame } from "@/components/GameScreenFrame";
import { VideoText } from "@/components/VideoText";
import { HelpModal } from "@/components/HelpModal";
import { SmallGameAction } from "@/components/SmallGameAction";
import { getBerlinDateKey } from "@/daily/date";
import { tokens } from "@/design/tokens";
import { lockedCells, solved, wordCells, writeCell, type CrosswordCells, type CrosswordPuzzle } from "@/games/kreuzwort/engine";
import { crosswordPuzzles } from "@/games/kreuzwort/generated/puzzles";
import { buildSimpleShareText } from "@/games/share/grid";
import { useFirstGameHelp } from "@/games/useFirstGameHelp";
import { useActiveTimer } from "@/hooks/useActiveTimer";
import { getHintPolicy, requestAdHint } from "@/hints/policy";
import { useHintWallet } from "@/hints/useHintWallet";
import { loadProgress, saveProgress } from "@/storage/progress";
import { useGameRecorder } from "@/stats/recorder";

const GAME_ID = "kreuzwort";
type State = { puzzleId: string; cells: CrosswordCells; status: "playing" | "won" | "revealed"; attempts: number; checkedWords?: number[]; wrongChecks?: number; overtime?: boolean; lossAttemptCount?: number };
const pick = () => crosswordPuzzles[Math.floor(Math.random() * crosswordPuzzles.length)] as CrosswordPuzzle;
const initial = (puzzle: CrosswordPuzzle): State => ({ puzzleId: puzzle.id, cells: {}, status: "playing", attempts: 0 });

export default function CrosswordRoute() {
  return <CrosswordScreen />;
}

function Cell({ value, active, selected, verified, size, onPress, label }: { value: string; active: boolean; selected: boolean; verified: boolean; size: number; onPress: () => void; label: string }) {
  const progress = useSharedValue(selected ? 1 : 0);
  const correct = useSharedValue(verified ? 1 : 0);
  const flip = useSharedValue(1);
  const reducedMotion = useReducedMotion();
  useEffect(() => { progress.value = withTiming(selected ? 1 : 0, { duration: 200 }); }, [progress, selected]);
  useEffect(() => {
    correct.value = withTiming(verified ? 1 : 0, { duration: 200 });
    if (verified && !reducedMotion) flip.value = withSequence(withTiming(0.08, { duration: 100 }), withTiming(1, { duration: 100 }));
  }, [correct, flip, reducedMotion, verified]);
  const animatedStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(correct.value, [0, 1], [interpolateColor(progress.value, [0, 1], [active ? tokens.surface.subdued : tokens.surface.tile, tokens.palette.warning[50]]), tokens.palette.success[50]]),
    transform: [{ scaleY: flip.value }],
  }));
  return <Pressable accessibilityLabel={label} accessibilityRole="button" onPress={onPress}>
    <Animated.View style={[styles.cell, { width: size, height: size }, animatedStyle]}><Text style={[styles.letter, { fontSize: Math.min(22, size * 0.52) }]}>{value}</Text></Animated.View>
  </Pressable>;
}

function CrosswordScreen() {
  const router = useRouter();
  const posthog = usePostHog();
  const stats = useGameRecorder();
  const wallet = useHintWallet();
  const dateKey = getBerlinDateKey();
  const started = useGameStarted(posthog, GAME_ID, dateKey);
  const { width } = useWindowDimensions();
  const [height, setHeight] = useState(400);
  const [puzzle, setPuzzle] = useState<CrosswordPuzzle>(pick);
  const [state, setState] = useState<State>(() => initial(puzzle));
  useGameAnalyticsProgress(GAME_ID, state.attempts, state.checkedWords?.length ?? 0);
  const [loaded, setLoaded] = useState(false);
  const [selectedWord, setSelectedWord] = useState(0);
  const [cursor, setCursor] = useState(0);
  const checkedWords = state.checkedWords ?? [];
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [resultVisible, setResultVisible] = useState(false);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const { elapsedSeconds, reset: resetTimer } = useActiveTimer(state.status === "playing", finishedAt);
  const hintPending = useRef(false);
  const help = useFirstGameHelp({ enabled: loaded && state.status === "playing", gameId: GAME_ID, onAutomaticOpen: () => captureEvent(posthog, "help_opened", { gameId: GAME_ID, dateKey, source: "automatic" }) });
  const activeWord = puzzle.words[selectedWord] ?? puzzle.words[0]!;
  const activeCells = wordCells(activeWord);
  const locked = lockedCells(puzzle, state.cells, checkedWords);
  const boardCells = new Set(puzzle.words.flatMap(wordCells));
  const cellSize = Math.max(20, Math.floor(Math.min((width - 40) / puzzle.cols, Math.max(140, height - 100) / puzzle.rows, 44)));

  useEffect(() => {
    captureEvent(posthog, "screen_viewed", { screen: GAME_ID, params: { dateKey } });
    loadProgress<State>(GAME_ID, dateKey).then((saved) => {
      const savedPuzzle = saved?.puzzle as CrosswordPuzzle | undefined;
      const restored = savedPuzzle?.id === saved?.puzzleId && Array.isArray(savedPuzzle?.words) && savedPuzzle.words.length > 0
        ? savedPuzzle
        : crosswordPuzzles.find((item) => item.id === saved?.puzzleId);
      if (restored && saved?.status === "playing" && saved.state?.puzzleId === restored.id) {
        setPuzzle(restored);
        setState(saved.state);
      }
      setLoaded(true);
    });
  }, [dateKey, posthog]);

  useEffect(() => {
    if (!loaded) return;
    void saveProgress({ gameId: GAME_ID, dateKey, puzzleId: puzzle.id, puzzleVersion: puzzle.version, puzzle, status: state.status, draft: Object.values(state.cells), state,
      officialOutcome: state.overtime ? "lost" : undefined, continuedAfterLoss: state.overtime, officialLossAttemptCount: state.lossAttemptCount,
      solvedAfterLoss: state.overtime && state.status === "won", postLossCompletion: state.overtime && state.status !== "playing" ? (state.status === "won" ? "solved" : "revealed") : undefined });
  }, [dateKey, loaded, puzzle, state]);

  function start() {
    started(puzzle.id);
    stats.start({ gameId: GAME_ID, playDate: dateKey, puzzleId: puzzle.id, gameVersion: puzzle.version });
  }
  function select(index: number, position = 0) {
    const cells = wordCells(puzzle.words[index]!);
    const editable = cells.findIndex((key, i) => i >= position && !locked.has(key));
    const firstEditable = cells.findIndex((key) => !locked.has(key));
    setSelectedWord(index); setCursor(editable < 0 ? Math.max(firstEditable, 0) : editable); setMessage("");
  }
  function updateCell(key: string, value: string) {
    setState((previous) => {
      if (lockedCells(puzzle, previous.cells, previous.checkedWords ?? []).has(key)) return previous;
      return {
        ...previous,
        cells: writeCell(previous.cells, key, value),
        checkedWords: (previous.checkedWords ?? []).filter((index) => !wordCells(puzzle.words[index]!).includes(key) || previous.cells[key] === value.toLocaleUpperCase("de-DE")),
      };
    });
  }
  function letter(value: string) {
    if (!loaded || state.status !== "playing") return;
    const position = activeCells.findIndex((key, index) => index >= cursor && !locked.has(key));
    if (position < 0) { setMessage("Geprüfte Wörter sind gesperrt."); return; }
    start();
    updateCell(activeCells[position]!, value);
    const next = activeCells.findIndex((key, index) => index > position && !locked.has(key));
    setCursor(next < 0 ? position : next);
  }
  function backspace() {
    if (!loaded || state.status !== "playing") return;
    let position = !locked.has(activeCells[cursor]!) && state.cells[activeCells[cursor]!] ? cursor : cursor - 1;
    while (position >= 0 && locked.has(activeCells[position]!)) position--;
    if (position < 0) return;
    updateCell(activeCells[position]!, "");
    setCursor(position);
  }
  function finish(outcome: "won" | "revealed", cells: CrosswordCells, attempts: number) {
    if (!state.overtime) stats.recordEvent("round_finished", {
      wordCount: puzzle.words.length,
      filledCellCount: Object.values(state.cells).filter(Boolean).length,
      correctWordCount: puzzle.words.filter((word) => wordCells(word).every((key, index) => state.cells[key] === word.word[index])).length,
      checks: attempts,
      revealed: outcome === "revealed",
    });
    if (state.overtime) stats.finishAfterLoss(outcome === "won" ? "solved" : "revealed");
    else stats.finish(outcome);
    setState((previous) => ({ ...previous, cells, status: outcome, attempts }));
    setFinishedAt(Date.now());
    setResultVisible(true);
    if (outcome === "won" && !state.overtime) void wallet.onWin().catch(() => {});
    if (state.overtime && outcome === "won") captureEvent(posthog, "game_solved_after_loss", { gameId: GAME_ID, dateKey, attempts });
    if (!state.overtime) captureEvent(posthog, "game_completed", { gameId: GAME_ID, dateKey, durationMs: elapsedSeconds * 1000, attempts, outcome, success: outcome === "won" });
    setMessage(outcome === "won" ? state.overtime ? "Gelöst nach der Niederlage." : "Geschafft! Das Rätsel ist gelöst." : "Die Lösung wird angezeigt.");
  }
  function submit() {
    if (!loaded || state.status !== "playing") return;
    start();
    const guess = activeCells.map((key) => state.cells[key] ?? "").join("");
    if (guess.length !== activeCells.length) { setMessage("Trage zuerst alle Buchstaben ein."); return; }
    const attempts = state.attempts + 1;
    if (guess !== activeWord.word) {
      stats.recordRejectedGuess("Das Wort stimmt noch nicht.", guess, { wordIndex: selectedWord });
      const wrongChecks = (state.wrongChecks ?? 0) + 1;
      const lost = !state.overtime && wrongChecks >= 5;
      if (lost) {
        stats.finish("lost");
        stats.continueAfterLoss(attempts);
        captureEvent(posthog, "game_completed", { gameId: GAME_ID, dateKey, durationMs: elapsedSeconds * 1000, attempts, outcome: "lost", success: false });
        captureEvent(posthog, "game_continued_after_loss", { gameId: GAME_ID, dateKey, attempts });
      }
      setState((previous) => ({ ...previous, attempts, wrongChecks, overtime: previous.overtime || lost, lossAttemptCount: lost ? attempts : previous.lossAttemptCount }));
      setMessage(lost ? "Fünf Fehler. Die Runde ist verloren, du kannst unbegrenzt weiterknobeln." : "Das Wort stimmt noch nicht.");
      return;
    }
    stats.recordAcceptedGuess(guess, { wordIndex: selectedWord });
    const nextChecked = checkedWords.includes(selectedWord) ? checkedWords : [...checkedWords, selectedWord];
    if (nextChecked.length === puzzle.words.length && solved(puzzle, state.cells)) {
      setState((previous) => ({ ...previous, checkedWords: nextChecked }));
      finish("won", state.cells, attempts);
    }
    else {
      setState((previous) => ({ ...previous, attempts, checkedWords: nextChecked }));
      setMessage("Richtig! Wähle den nächsten Hinweis.");
    }
  }
  async function hint() {
    const index = activeCells.findIndex((key, i) => state.cells[key] !== activeWord.word[i]);
    if (!loaded || state.status !== "playing" || hintPending.current) return;
    if (index < 0) {
      captureEvent(posthog, "hint_unavailable", { gameId: GAME_ID, dateKey, reason: "no_hint_available" });
      setMessage("Für dieses Wort ist kein Hinweis verfügbar.");
      return;
    }
    hintPending.current = true;
    const policy = getHintPolicy();
    try {
      if (policy === "ads" ? !await requestAdHint() : !await wallet.tryConsume()) {
        captureEvent(posthog, "hint_unavailable", { gameId: GAME_ID, dateKey, reason: policy === "ads" ? "ad_unavailable" : "wallet_empty" });
        setMessage("Kein Hinweis verfügbar.");
        return;
      }
      start();
      stats.recordHint({ wordIndex: selectedWord, position: index });
      captureEvent(posthog, "hint_used", { gameId: GAME_ID, dateKey, source: policy === "ads" ? "ad" : "earned" });
      updateCell(activeCells[index]!, activeWord.word[index]!);
      setCursor(index);
    } catch {
      setMessage("Kein Hinweis verfügbar.");
    } finally {
      hintPending.current = false;
    }
  }
  function reveal() {
    setConfirm(false);
    start();
    const cells = { ...state.cells };
    puzzle.words.forEach((word) => wordCells(word).forEach((key, index) => { cells[key] = word.word[index]!; }));
    captureEvent(posthog, "solution_revealed", { gameId: GAME_ID, dateKey, attempts: state.attempts });
    finish("revealed", cells, state.attempts);
  }
  function next() {
    const choices = crosswordPuzzles.filter((item) => item.id !== puzzle.id);
    const nextPuzzle = choices[Math.floor(Math.random() * choices.length)] as CrosswordPuzzle;
    setResultVisible(false); setFinishedAt(null); resetTimer();
    setPuzzle(nextPuzzle); setState(initial(nextPuzzle)); setSelectedWord(0); setCursor(0); setMessage("");
  }

  return <>
    <GameScreenFrame dimVideoBackground title="Mini-Kreuzwort" progressLabel={state.overtime ? "Weiterraten · Runde verloren" : `${state.wrongChecks ?? 0}/5 Fehler`} onBack={() => { if (state.status === "playing" && Object.values(state.cells).some(Boolean)) captureEvent(posthog, "game_abandoned", { gameId: GAME_ID, dateKey, attempts: state.attempts, foundWordCount: state.checkedWords?.length ?? 0 }); router.back(); }} onHelp={() => { help.open(); captureEvent(posthog, "help_opened", { gameId: GAME_ID, dateKey, source: "manual" }); }} onContentLayout={setHeight} contentScroll
      actions={state.status === "playing" ? <><SmallGameAction disabled={!loaded} label={getHintPolicy() === "ads" ? "Hinweis (Werbung)" : `Hinweis (${wallet.wallet.balance}/3)`} onPress={hint} /><SmallGameAction disabled={!loaded} label="Lösung anzeigen" onPress={() => setConfirm(true)} variant="reveal" /></> : <SmallGameAction label="Neues Rätsel" onPress={next} />}
      keyboard={{ disabled: !loaded || state.status !== "playing", onLetter: letter, onBackspace: backspace, onSubmit: submit }}>
      <View style={styles.content}>
        <View style={styles.board}>
          {Array.from({ length: puzzle.rows }, (_, row) => <View key={row} style={styles.row}>
            {Array.from({ length: puzzle.cols }, (_, col) => {
              const key = `${row},${col}`;
              if (!boardCells.has(key)) return <View key={key} style={{ width: cellSize, height: cellSize }} />;
              const wordIndices = puzzle.words.flatMap((word, index) => wordCells(word).includes(key) ? [index] : []);
              const verified = locked.has(key);
              return <Cell key={key} value={state.cells[key] ?? ""} size={cellSize} active={activeCells.includes(key)} selected={activeCells[cursor] === key} verified={verified} label={`Zeile ${row + 1}, Spalte ${col + 1}, ${state.cells[key] || "leer"}`} onPress={() => {
                const current = activeCells.indexOf(key);
                const target = current < 0 ? wordIndices[0]! : wordIndices.length > 1 ? wordIndices.find((index) => index !== selectedWord)! : selectedWord;
                select(target, wordCells(puzzle.words[target]!).indexOf(key));
              }} />;
            })}
          </View>)}
        </View>
        <VideoText style={styles.clue}>{selectedWord + 1}/{puzzle.words.length} · {activeWord.vertical ? "Senkrecht" : "Waagerecht"}: {activeWord.clue}</VideoText>
        <View style={styles.actions}><SmallGameAction label="Vorheriger Hinweis" onPress={() => select((selectedWord + puzzle.words.length - 1) % puzzle.words.length)} /><SmallGameAction label="Nächster Hinweis" onPress={() => select((selectedWord + 1) % puzzle.words.length)} /></View>
        {message ? <VideoText accessibilityLiveRegion="polite" style={styles.message}>{message}</VideoText> : null}
      </View>
    </GameScreenFrame>
    <HelpModal visible={help.visible} title="Mini-Kreuzwort" paragraphs={["Fülle die Wörter mithilfe der Hinweise aus und prüfe jedes Wort. Richtig geprüfte Wörter sind gesperrt, auch an Kreuzungen.", "Fünf falsch geprüfte vollständige Wörter verlieren die Runde. Danach kannst du unbegrenzt weiterraten."]} onClose={help.close} />
    <ConfirmModal visible={confirm} title="Lösung anzeigen?" message="Die Runde zählt dann nicht als gelöst." confirmLabel="Lösung anzeigen" onCancel={() => setConfirm(false)} onConfirm={reveal} />
    <GameResultModal
      visible={resultVisible}
      title="Mini-Kreuzwort"
      gameId={GAME_ID}
      dateKey={dateKey}
      outcome={state.overtime ? "lost" : state.status}
      success={state.status === "won" && !state.overtime}
      message={state.status === "won" ? state.overtime ? "Nach der Niederlage gelöst." : "Du hast das Kreuzworträtsel gelöst." : "Die Lösung wurde aufgedeckt."}
      stats={[{ label: "Wörter", value: puzzle.words.length }, { label: "Geprüft", value: state.attempts }]}
      actionLabel="Neues Rätsel"
      secondaryLabel="Gitter ansehen"
      onHome={() => setResultVisible(false)}
      onNext={next}
      onViewed={() => captureEvent(posthog, "result_viewed", { gameId: GAME_ID, dateKey, scope: "game", outcome: state.overtime ? "lost" : state.status, success: state.status === "won" && !state.overtime })}
      onFeedback={(rating) => captureEvent(posthog, "game_feedback_submitted", { gameId: GAME_ID, dateKey, rating, outcome: state.overtime ? "lost" : state.status })}
      onShare={() => captureEvent(posthog, "result_shared", { gameId: GAME_ID, dateKey, scope: "game", outcome: state.overtime ? "lost" : state.status })}
      shareText={buildSimpleShareText("Mini-Kreuzwort", dateKey, state.overtime ? "lost" : state.status, `${puzzle.words.length} Wörter`)}
    />
  </>;
}

const styles = StyleSheet.create({
  content: { alignItems: "center", gap: 8 },
  board: { alignItems: "center" },
  row: { flexDirection: "row" },
  cell: { alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#a8a196", borderRadius: 3 },
  letter: { color: tokens.color.ink, fontFamily: tokens.font.ui.semibold, minWidth: 12, textAlign: "center" },
  clue: { color: tokens.color.ink, fontFamily: tokens.font.ui.semibold, fontSize: 16, textAlign: "center" },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 6 },
  message: { color: tokens.color.muted, textAlign: "center" },
});
