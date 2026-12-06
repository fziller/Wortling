import { useRouter } from "expo-router";
import { usePostHog } from "posthog-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeIn, interpolateColor, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from "react-native-reanimated";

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
import { findWord, wordCells, type Cell, type SearchPuzzle, type SearchWord } from "@/games/wortsuche/engine";
import { wortsuchePuzzles } from "@/games/wortsuche/generated/puzzles";
import { buildSimpleShareText } from "@/games/share/grid";
import { useFirstGameHelp } from "@/games/useFirstGameHelp";
import { useActiveTimer } from "@/hooks/useActiveTimer";
import { getHintPolicy, requestAdHint } from "@/hints/policy";
import { useHintWallet } from "@/hints/useHintWallet";
import { loadProgress, saveProgress } from "@/storage/progress";
import { getRecentRoundIds, hydrateRecentRounds, rememberRecentRound } from "@/storage/recentRounds";
import { useGameRecorder } from "@/stats/recorder";

const GAME_ID = "wortsuche";
const MARKER_COLORS = [tokens.palette.success[500], tokens.color.secondary, tokens.palette.warning[500], tokens.palette.primary[500]];
type State = { puzzleId: string; found: number[]; hint: number | null; attempts: number; status: "playing" | "won" | "revealed"; recent: string[] };
const pick = (recent: readonly string[] = []): SearchPuzzle => {
  const choices = wortsuchePuzzles.filter((puzzle) => !recent.includes(puzzle.id));
  return choices[Math.floor(Math.random() * choices.length)]!;
};
const initial = (puzzle: SearchPuzzle, recent: string[] = []): State => ({ puzzleId: puzzle.id, found: [], hint: null, attempts: 0, status: "playing", recent: [puzzle.id, ...recent.filter((id) => id !== puzzle.id)].slice(0, 10) });

type Drag = { startRow: number; startCol: number; endRow: number; endCol: number; active: boolean };
function Tile({ letter, size, active, found, onPress, label, row, col, drag, error }: { letter: string; size: number; active: boolean; found: boolean; onPress: () => void; label: string; row: number; col: number; drag: SharedValue<Drag>; error: number }) {
  const value = useSharedValue(found ? 2 : active ? 1 : 0);
  const flip = useSharedValue(0);
  const shake = useSharedValue(0);
  const errorOpacity = useSharedValue(0);
  const previousFound = useRef(found);
  const reduced = useReducedMotion();
  useEffect(() => { value.value = withTiming(found ? 2 : active ? 1 : 0, { duration: 200 }); }, [value, active, found]);
  useEffect(() => {
    if (found && !previousFound.current && !reduced) flip.value = withSequence(withTiming(90, { duration: 180 }), withTiming(0, { duration: 180 }));
    previousFound.current = found;
  }, [found, flip, reduced]);
  useEffect(() => {
    if (error) {
      errorOpacity.value = withSequence(withTiming(1, { duration: 80 }), withDelay(140, withTiming(0, { duration: 200 })));
      if (!reduced) shake.value = withSequence(withTiming(-4, { duration: 55 }), withTiming(4, { duration: 55 }), withTiming(-3, { duration: 55 }), withTiming(0, { duration: 55 }));
    }
  }, [error, errorOpacity, reduced, shake]);
  const motion = useAnimatedStyle(() => ({ transform: [{ perspective: 500 }, { rotateY: `${flip.value}deg` }, { translateX: shake.value }] }));
  const errorStyle = useAnimatedStyle(() => ({ opacity: errorOpacity.value }));
  const animated = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(value.value, [0, 1, 2], ["rgba(255,255,255,0)", tokens.palette.warning[50], "rgba(255,255,255,0)"]) }));
  const outline = useAnimatedStyle(() => {
    const d = drag.value;
    const dr = d.endRow - d.startRow, dc = d.endCol - d.startCol;
    const valid = dr === 0 || dc === 0 || Math.abs(dr) === Math.abs(dc);
    const distance = Math.max(Math.abs(dr), Math.abs(dc));
    const r = row - d.startRow, c = col - d.startCol;
    const step = Math.max(Math.abs(r), Math.abs(c));
    const highlighted = d.active && valid && step <= distance && r === Math.sign(dr) * step && c === Math.sign(dc) * step;
    return { opacity: highlighted ? 1 : 0 };
  });
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
    <Animated.View style={[styles.tile, { width: size, height: size }, animated, motion]}><Text style={[styles.letter, { fontSize: Math.min(20, size * 0.52) }]}>{letter}</Text><Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: 2, borderColor: tokens.color.primary, borderRadius: 3 }, outline]} /><Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: 2, borderColor: tokens.palette.danger[500], borderRadius: 3 }, errorStyle]} /></Animated.View>
  </Pressable>;
}

function FoundMarker({ word, size, color }: { word: SearchWord; size: number; color: string }) {
  const dx = word.dc * (word.word.length - 1) * size;
  const dy = word.dr * (word.word.length - 1) * size;
  const height = size * 0.68;
  const width = Math.hypot(dx, dy) + height;
  return <Animated.View pointerEvents="none" entering={FadeIn.duration(200)} style={{
    position: "absolute",
    left: (word.col + 0.5) * size + dx / 2 - width / 2,
    top: (word.row + 0.5) * size + dy / 2 - height / 2,
    width,
    height,
    borderRadius: height / 2,
    transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
  }}>
    <View style={{ flex: 1, borderRadius: height / 2, backgroundColor: color, opacity: 0.35 }} />
  </Animated.View>;
}

export default function WortsucheScreen() {
  const router = useRouter();
  const posthog = usePostHog();
  const stats = useGameRecorder();
  const wallet = useHintWallet();
  const dateKey = getBerlinDateKey();
  const started = useGameStarted(posthog, GAME_ID, dateKey);
  const { width } = useWindowDimensions();
  const [height, setHeight] = useState(500);
  const [puzzle, setPuzzle] = useState<SearchPuzzle>(pick);
  const [state, setState] = useState<State>(() => initial(puzzle));
  useGameAnalyticsProgress(GAME_ID, state.attempts, state.found.length);
  const [loaded, setLoaded] = useState(false);
  const [selected, setSelected] = useState<Cell | null>(null);
  const [message, setMessage] = useState("");
  const [errorSelection, setErrorSelection] = useState<{ id: number; cells: string[] } | null>(null);
  const errorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resultTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const errorId = useRef(0);
  useEffect(() => () => { if (errorTimer.current) clearTimeout(errorTimer.current); if (resultTimer.current) clearTimeout(resultTimer.current); }, []);
  const [confirm, setConfirm] = useState(false);
  const [resultVisible, setResultVisible] = useState(false);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const pending = useRef(false);
  const { elapsedSeconds, reset: resetTimer } = useActiveTimer(state.status === "playing", finishedAt);
  const help = useFirstGameHelp({ enabled: loaded && state.status === "playing", gameId: GAME_ID, onAutomaticOpen: () => captureEvent(posthog, "help_opened", { gameId: GAME_ID, dateKey, source: "automatic" }) });
  const size = Math.max(20, Math.floor(Math.min((width - 40) / 10, Math.max(220, height - 140) / 10, 44)));
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const drag = useSharedValue<Drag>({ startRow: 0, startCol: 0, endRow: 0, endCol: 0, active: false });
  const markerColors = useMemo(() => {
    const cells = puzzle.words.map((word) => new Set(wordCells(word).map(({ row, col }) => `${row},${col}`)));
    const colors: number[] = [];
    for (let i = 0; i < cells.length; i++) {
      const used = new Set(colors.filter((_, j) => [...cells[i]!].some((cell) => cells[j]!.has(cell))));
      const available = MARKER_COLORS.map((_, offset) => (i + offset) % MARKER_COLORS.length).find((color) => !used.has(color));
      colors.push(available ?? i % MARKER_COLORS.length);
    }
    return colors;
  }, [puzzle]);

  useEffect(() => {
    captureEvent(posthog, "screen_viewed", { screen: GAME_ID, params: { dateKey } });
    void Promise.all([loadProgress<State>(GAME_ID, dateKey), hydrateRecentRounds()]).then(([saved]) => {
      const restored = saved?.puzzle as SearchPuzzle | undefined;
      if (saved?.status === "playing" && restored?.id === saved.state?.puzzleId && Array.isArray(restored.grid) && Array.isArray(restored.words)) {
        setPuzzle(restored);
        setState(saved.state);
      } else {
        const recent = [...getRecentRoundIds(GAME_ID)];
        const next = pick(recent);
        setPuzzle(next);
        setState(initial(next, recent));
        rememberRecentRound(GAME_ID, next.id);
      }
      setLoaded(true);
    });
  }, [dateKey, posthog]);

  useEffect(() => {
    if (!loaded) return;
    void saveProgress({ gameId: GAME_ID, dateKey, puzzleId: puzzle.id, puzzleVersion: puzzle.version, puzzle, status: state.status, draft: state.found, state });
  }, [dateKey, loaded, puzzle, state]);

  function start() {
    started(puzzle.id);
    stats.start({ gameId: GAME_ID, playDate: dateKey, puzzleId: puzzle.id, gameVersion: puzzle.version });
  }
  function finish(outcome: "won" | "revealed", found: number[], attempts: number) {
    stats.recordEvent("round_finished", { wordCount: puzzle.words.length, foundCount: found.length });
    stats.finish(outcome);
    setState((previous) => ({ ...previous, found, attempts, status: outcome }));
    setFinishedAt(Date.now());
    if (outcome === "won") resultTimer.current = setTimeout(() => setResultVisible(true), 420);
    else setResultVisible(true);
    if (outcome === "won") void wallet.onWin().catch(() => {});
    captureEvent(posthog, "game_completed", { gameId: GAME_ID, dateKey, durationMs: elapsedSeconds * 1000, attempts, outcome, success: outcome === "won" });
  }
  function submit(from: Cell, to: Cell) {
    if (!loaded || state.status !== "playing") return;
    start();
    const index = findWord(puzzle, from, to);
    const attempts = state.attempts + 1;
    setSelected(null);
    if (index < 0 || state.found.includes(index)) {
      const dr = to.row - from.row, dc = to.col - from.col;
      const length = Math.max(Math.abs(dr), Math.abs(dc));
      const straight = dr === 0 || dc === 0 || Math.abs(dr) === Math.abs(dc);
      const cells = straight ? Array.from({ length: length + 1 }, (_, i) => `${from.row + Math.sign(dr) * i},${from.col + Math.sign(dc) * i}`) : [`${from.row},${from.col}`, `${to.row},${to.col}`];
      if (errorTimer.current) clearTimeout(errorTimer.current);
      setErrorSelection({ id: ++errorId.current, cells });
      errorTimer.current = setTimeout(() => setErrorSelection(null), 450);
      stats.recordRejectedGuess(index < 0 ? "Kein gesuchtes Wort." : "Das Wort hattest du schon.");
      setState((previous) => ({ ...previous, attempts }));
      setMessage(index < 0 ? "Hier liegt kein gesuchtes Wort." : "Dieses Wort hast du schon gefunden.");
      return;
    }
    stats.recordAcceptedGuess(puzzle.words[index]!.word, { wordIndex: index });
    const found = [...state.found, index];
    setMessage("Gefunden!");
    if (found.length === puzzle.words.length) finish("won", found, attempts);
    else setState((previous) => ({ ...previous, found, attempts, hint: previous.hint === index ? null : previous.hint }));
  }
  function tap(cell: Cell) {
    if (!loaded || state.status !== "playing") return;
    if (!selected) { start(); setSelected(cell); setMessage(""); }
    else if (selected.row === cell.row && selected.col === cell.col) setSelected(null);
    else submit(selected, cell);
  }
  function swipe(x1: number, y1: number, x2: number, y2: number) {
    const cell = (x: number, y: number) => ({ row: Math.floor(y / size), col: Math.floor(x / size) });
    const from = cell(x1, y1), to = cell(x2, y2);
    if ([from.row, from.col, to.row, to.col].some((n) => n < 0 || n > 9)) return;
    submit(from, to);
  }
  const pan = Gesture.Pan().enabled(loaded && state.status === "playing").minDistance(8).onBegin((event) => {
    startX.value = event.x; startY.value = event.y;
    const row = Math.floor(event.y / size), col = Math.floor(event.x / size);
    drag.value = { startRow: row, startCol: col, endRow: row, endCol: col, active: true };
  }).onUpdate((event) => {
    drag.value = { ...drag.value, endRow: Math.floor(event.y / size), endCol: Math.floor(event.x / size) };
  }).onEnd((event, success) => {
    if (success) runOnJS(swipe)(startX.value, startY.value, event.x, event.y);
  }).onFinalize(() => {
    drag.value = { ...drag.value, active: false };
  });
  async function hint() {
    const index = puzzle.words.findIndex((_, i) => !state.found.includes(i));
    if (!loaded || state.status !== "playing" || pending.current || index < 0) return;
    if (state.hint === index) { setMessage("Der Anfang dieses Wortes ist bereits markiert."); return; }
    pending.current = true;
    const policy = getHintPolicy();
    try {
      if (policy === "ads" ? !await requestAdHint() : !await wallet.tryConsume()) {
        captureEvent(posthog, "hint_unavailable", { gameId: GAME_ID, dateKey, reason: policy === "ads" ? "ad_unavailable" : "wallet_empty" });
        setMessage("Kein Hinweis verfügbar.");
        return;
      }
      start();
      stats.recordHint({ wordIndex: index });
      captureEvent(posthog, "hint_used", { gameId: GAME_ID, dateKey, source: policy === "ads" ? "ad" : "earned" });
      setState((previous) => ({ ...previous, hint: index }));
      setMessage(`Anfang von ${puzzle.words[index]!.word} markiert.`);
    } catch { setMessage("Kein Hinweis verfügbar."); }
    finally { pending.current = false; }
  }
  function reveal() {
    setConfirm(false);
    start();
    captureEvent(posthog, "solution_revealed", { gameId: GAME_ID, dateKey, attempts: state.attempts });
    finish("revealed", state.found, state.attempts);
  }
  function next() {
    const recent = [...getRecentRoundIds(GAME_ID)];
    const nextPuzzle = pick(recent);
    rememberRecentRound(GAME_ID, nextPuzzle.id);
    setPuzzle(nextPuzzle); setState(initial(nextPuzzle, recent)); setSelected(null); setMessage("");
    setResultVisible(false); setFinishedAt(null); resetTimer();
  }
  const visibleWords = state.status === "revealed" ? puzzle.words.map((_, i) => i) : state.found;
  const marked = new Set(visibleWords.flatMap((index) => wordCells(puzzle.words[index]!).map(({ row, col }) => `${row},${col}`)));
  const hintCell = state.hint === null ? null : puzzle.words[state.hint];
  return <>
    <GameScreenFrame dimVideoBackground title="Wortsuche" progressLabel={`${state.found.length}/${puzzle.words.length} Wörter`} onBack={() => {
      if (state.status === "playing" && (state.attempts || state.hint !== null)) captureEvent(posthog, "game_abandoned", { gameId: GAME_ID, dateKey, attempts: state.attempts, foundWordCount: state.found.length });
      router.back();
    }} onHelp={() => { help.open(); captureEvent(posthog, "help_opened", { gameId: GAME_ID, dateKey, source: "manual" }); }} onContentLayout={setHeight} contentScroll
      actions={state.status === "playing" ? <><SmallGameAction disabled={!loaded} label={getHintPolicy() === "ads" ? "Hinweis (Werbung)" : `Hinweis (${wallet.wallet.balance}/3)`} onPress={hint} /><SmallGameAction disabled={!loaded} label="Lösung anzeigen" onPress={() => setConfirm(true)} variant="reveal" /></> : <SmallGameAction label="Neues Rätsel" onPress={next} />}>
      <View style={styles.content}>
        <GestureDetector gesture={pan}><View style={{ backgroundColor: tokens.palette.neutral[0] }}>
          {visibleWords.map((index) => <FoundMarker key={`${puzzle.id}-${index}`} word={puzzle.words[index]!} size={size} color={MARKER_COLORS[markerColors[index]!]!} />)}
          {puzzle.grid.map((row, r) => <View key={r} style={styles.row}>{[...row].map((letter, c) => <Tile key={c} row={r} col={c} drag={drag} error={errorSelection?.cells.includes(`${r},${c}`) ? errorSelection.id : 0} letter={letter} size={size} found={marked.has(`${r},${c}`)} active={(selected?.row === r && selected.col === c) || (hintCell?.row === r && hintCell.col === c)} label={`Zeile ${r + 1}, Spalte ${c + 1}, ${letter}`} onPress={() => tap({ row: r, col: c })} />)}</View>)}
        </View></GestureDetector>
        <View style={styles.words}>{puzzle.words.map((word, index) => <VideoText key={word.word} style={[styles.word, state.found.includes(index) && styles.foundWord]}>{word.word}</VideoText>)}</View>
        {message ? <VideoText accessibilityLiveRegion="polite" style={styles.message}>{message}</VideoText> : null}
      </View>
    </GameScreenFrame>
    <HelpModal visible={help.visible} title="Wortsuche" paragraphs={["Finde alle Wörter im Gitter. Sie können waagerecht, senkrecht oder diagonal und auch rückwärts stehen.", "Streiche über ein Wort oder tippe seinen Anfang und sein Ende an."]} onClose={help.close} />
    <ConfirmModal visible={confirm} title="Lösung anzeigen?" message="Die Runde zählt dann nicht als gelöst." confirmLabel="Lösung anzeigen" onCancel={() => setConfirm(false)} onConfirm={reveal} />
    <GameResultModal visible={resultVisible} title="Wortsuche" gameId={GAME_ID} dateKey={dateKey} outcome={state.status} success={state.status === "won"} message={state.status === "won" ? "Du hast alle Wörter gefunden." : "Die Lösung wurde aufgedeckt."} stats={[{ label: "Gefunden", value: state.found.length }, { label: "Versuche", value: state.attempts }]} actionLabel="Neues Rätsel" onViewGrid={() => setResultVisible(false)} onHome={() => router.replace("/")} onNext={next}
      onViewed={() => captureEvent(posthog, "result_viewed", { gameId: GAME_ID, dateKey, scope: "game", outcome: state.status, success: state.status === "won" })}
      onFeedback={(rating) => captureEvent(posthog, "game_feedback_submitted", { gameId: GAME_ID, dateKey, rating, outcome: state.status })}
      onShare={() => captureEvent(posthog, "result_shared", { gameId: GAME_ID, dateKey, scope: "game", outcome: state.status })}
      shareText={buildSimpleShareText("Wortsuche", dateKey, state.status, `${state.found.length}/${puzzle.words.length} Wörter`)} />
  </>;
}

const styles = StyleSheet.create({
  content: { alignItems: "center", gap: 12 },
  row: { flexDirection: "row" },
  tile: { alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#d2cabc", borderRadius: 3 },
  letter: { color: tokens.color.ink, fontFamily: tokens.font.ui.semibold, textAlign: "center" },
  words: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 10 },
  word: { color: tokens.color.ink, fontFamily: tokens.font.ui.semibold, fontSize: 15 },
  foundWord: { color: tokens.color.muted, textDecorationLine: "line-through" },
  message: { color: tokens.color.muted, textAlign: "center" },
});
