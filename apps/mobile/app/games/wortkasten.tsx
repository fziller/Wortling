import { useRouter } from "expo-router";
import { usePostHog } from "posthog-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { Image, StyleSheet, Text, View, Pressable, ScrollView } from "react-native";
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";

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
import { gameHelp } from "@/games/help";
import { buildSimpleShareText } from "@/games/share/grid";
import { useFirstGameHelp } from "@/games/useFirstGameHelp";
import { wortkastenAllowedWords, wortkastenHintWordRanges } from "@/games/wortkasten/content";
import { createNextWortkastenGame, restoreWortkastenPuzzle } from "@/games/wortkasten/daily";
import { applyHint, coveredLetters, createWortkastenState, revealWortkasten, submitWortkasten, sideOf } from "@/games/wortkasten/engine";
import type { WortkastenState } from "@/games/wortkasten/types";
import { useActiveTimer } from "@/hooks/useActiveTimer";
import { getHintPolicy, requestAdHint } from "@/hints/policy";
import { useHintWallet } from "@/hints/useHintWallet";
import { isStartedProgress, loadProgress, mergeCompletedStatus, saveProgress, type StoredProgress } from "@/storage/progress";
import { useGameRecorder } from "@/stats/recorder";
import { useAchievement } from "@/stats/useAchievement";
import { useEasyRound } from "@/onboarding/easyRounds";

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
  useGameAnalyticsProgress(GAME_ID, state.chain.length);
  const [input, setInput] = useState("");
  const [message, setMessage] = useState("");
  const [progressLoaded, setProgressLoaded] = useState(false);
  const [revealVisible, setRevealVisible] = useState(false);
  const [resultVisible, setResultVisible] = useState(false);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const { puzzle, dateKey } = game;
  const achievement = useAchievement("wortkasten", puzzle.id);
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

  const requiredStart = useMemo(() => (state.chain.length > 0 ? state.chain[state.chain.length - 1]!.slice(-1) : ""), [state.chain]);

  useEffect(() => {
    if (state.status === "playing") {
      if (requiredStart && !input.startsWith(requiredStart)) setInput(requiredStart);
      if (!requiredStart && input) setInput("");
    }
  }, [state.status, requiredStart]);

  useEffect(() => { captureEvent(posthog, "screen_viewed", { screen: GAME_ID, params: { dateKey } }); }, [dateKey, posthog]);

  useEffect(() => {
    Promise.all([loadProgress<WortkastenState>(GAME_ID, today), useEasyRound()]).then(([progress, easy]) => {
      completedAtRef.current = progress?.completedAt;
      completedStatusRef.current = progress?.completedStatus;
      const restoredPuzzle = restoreWortkastenPuzzle(progress?.puzzle);
      // Only a still-running round is resumed. Completed free-play rounds draw
      // a fresh board instead of reopening the old result.
      if (progress?.status === "playing" && isStartedProgress(progress) && restoredPuzzle && progress.state.puzzleId === restoredPuzzle.id) {
        const restoredState = progress.state as WortkastenState & { input?: string };
        setGame({ dateKey: progress.dateKey, puzzle: restoredPuzzle, state: restoredState });
        setState(restoredState);
        setInput(restoredState.input ?? "");
        setFinishedAt(progress.completedAt ? Date.parse(progress.completedAt) : null);
      } else {
        // Fresh board for this visit: do not carry the previous round's
        // completion metadata into the new round.
        completedAtRef.current = undefined;
        completedStatusRef.current = undefined;
        setFinishedAt(null);
        if (easy) {
          const next = createNextWortkastenGame(undefined, today, true);
          setGame(next);
          setState(next.state);
        }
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
    saveProgress({ gameId: GAME_ID, dateKey, puzzle, puzzleId: puzzle.id, puzzleVersion: puzzle.version, status: state.status, completedStatus, completedAt, draft: input, state: { ...state, input, completedAt } });
  }, [dateKey, input, progressLoaded, puzzle, state]);

  function startStats() {
    trackGameStarted(puzzle.id, puzzle.difficulty);
    stats.start({ gameId: GAME_ID, playDate: dateKey, puzzleId: puzzle.id, gameVersion: puzzle.version, wordLength: 12, difficulty: puzzle.difficulty });
  }

  function isTileDisabled(letter: string) {
    if (state.status !== "playing") return true;
    if (requiredStart && input.length === 0) return letter !== requiredStart;
    const last = input.length > 0 ? input[input.length - 1] : (requiredStart || "");
    if (last && sideOf(puzzle, letter) === sideOf(puzzle, last)) return true;
    return false;
  }

  function addLetter(letter: string) {
    if (!progressLoaded || state.status !== "playing") return;
    if (requiredStart && input === requiredStart && letter === requiredStart) return; // already locked
    if (isTileDisabled(letter)) return;
    startStats();
    setInput((value) => value + letter);
  }

  function backspace() { setInput((value) => Array.from(value).slice(0, -1).join("")); }

  function finish(outcome: "won" | "revealed", next: WortkastenState) {
    const finalCoverage = coveredLetters(puzzle, next.chain);
    stats.recordEvent("round_finished", {
      difficulty: puzzle.difficulty,
      minimumMoves: puzzle.minimumMoves,
      moves: next.chain.length,
      moveIndex: next.chain.length,
      usedLetterCount: finalCoverage,
      hintAdditions: 0,
      finalCoverage,
      revealed: outcome === "revealed",
    });
    stats.finish(outcome, outcome === "won" ? achievement.check : undefined);
    setFinishedAt(Date.now());
    setResultVisible(true);
    captureEvent(posthog, "game_completed", { gameId: GAME_ID, dateKey, durationMs: elapsedSeconds * 1000, attempts: next.chain.length, outcome, success: outcome === "won" });
  }

  function submit() {
    if (!input) return;
    startStats();
    const result = submitWortkasten(puzzle, state, input, wortkastenAllowedWords);
    if (!result.ok) {
      const meta = { difficulty: puzzle.difficulty, minimumMoves: puzzle.minimumMoves, moves: state.chain.length, moveIndex: state.chain.length, usedLetterCount: result.state ? coveredLetters(puzzle, result.state.chain) : progress, hintAdditions: 0, finalCoverage: progress, revealed: false };
      stats.recordRejectedGuess(result.reason, input, meta);
      setMessage(result.reason);
      return;
    }
    const meta = { difficulty: puzzle.difficulty, minimumMoves: puzzle.minimumMoves, moves: result.state.chain.length, moveIndex: result.state.chain.length, usedLetterCount: result.covered, hintAdditions: 0, finalCoverage: result.covered, revealed: false };
    stats.recordAcceptedGuess(result.word, meta);
    setState(result.state); setInput(""); setMessage(`${result.covered}/12 Buchstaben genutzt.`);
    if (result.won) {
      hintWallet.onWin().then((granted) => { if (granted) setMessage("Kasten geknackt. Hinweis erhalten! 💡"); });
      finish("won", result.state);
    }
  }

  async function useHint() {
    const next = applyHint(puzzle, state, wortkastenAllowedWords, wortkastenHintWordRanges);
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
    const meta = { difficulty: puzzle.difficulty, minimumMoves: puzzle.minimumMoves, moves: next.chain.length, moveIndex: next.chain.length, usedLetterCount: coveredLetters(puzzle, next.chain), hintAdditions: 1, finalCoverage: coveredLetters(puzzle, next.chain), revealed: false };
    stats.recordHint({ source, wordLength: word.length, ...meta });
    captureEvent(posthog, "hint_used", { gameId: GAME_ID, dateKey, source });
    setState(next); setMessage(`Hinweis: ${word.toLocaleUpperCase("de-DE")}`);
    if (next.status === "won") finish("won", next);
  }

  function reveal() {
    startStats();
    const next = revealWortkasten(puzzle, state);
    captureEvent(posthog, "solution_revealed", { gameId: GAME_ID, dateKey, attempts: state.chain.length });
    setState(next); setInput(""); setRevealVisible(false); setMessage("Runde aufgedeckt.");
    finish("revealed", next);
  }

  async function nextGame() {
    const next = createNextWortkastenGame(puzzle.id, today, await useEasyRound());
    setGame(next); setState(next.state); setInput(""); setMessage(""); setResultVisible(false); setFinishedAt(null); resetTimer();
  }

  function goBack() {
    if (state.status === "playing" && state.chain.length) captureEvent(posthog, "game_abandoned", { gameId: GAME_ID, dateKey, attempts: state.chain.length });
    if (router.canGoBack()) router.back(); else router.replace("/");
  }

  const sides = puzzle.sides;
  const top = sides[0];
  const right = sides[1];
  const bottom = sides[2];
  const left = sides[3];

  const playerChain = state.chain.map((word) => word.toLocaleUpperCase("de-DE")).join(" → ");
  const exampleChain = puzzle.solutionWords.map((word) => word.toLocaleUpperCase("de-DE")).join(" → ");
  const resultMessage = state.status === "won"
    ? `Deine Lösung · ${state.chain.length} Wörter. Optimum: ${puzzle.minimumMoves}.`
    : `Deine Kette · ${state.chain.length} Wörter · ${progress}/12 Buchstaben.`;

  return (
    <GameScreenFrame
      dimVideoBackground
      actions={state.status === "playing" ? (
        <View style={styles.actionRow}>
          <SmallGameAction disabled={hintDisabled} label={hintLabel} onPress={useHint} />
          <SmallGameAction label="Lösung anzeigen" onPress={() => setRevealVisible(true)} variant="reveal" />
        </View>
      ) : null}
      keyboard={{ disabled: state.status !== "playing", onBackspace: backspace, onLetter: addLetter, onSubmit: submit, showLetters: false, submitDisabled: !input }}
      onBack={goBack}
      onHelp={() => { captureEvent(posthog, "help_opened", { gameId: GAME_ID, dateKey, source: "manual" }); help.open(); }}
      progressLabel={`${progress}/12 Buchstaben`}
      title="Wortkasten"
    >
      <ScrollView style={styles.scroller} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.wrap}>
          {/* Ring board: outer sides left/right, top/bottom centered — corners stay empty */}
          <View style={styles.boardRing}>
            <View style={styles.boardRow}>
              <View style={styles.boardGap} />
              {top.map((letter) => (
                <BoardLetter key={letter} letter={letter} used={usedLetters.has(letter)} disabled={isTileDisabled(letter)} locked={requiredStart === letter && input === requiredStart} onPress={() => addLetter(letter)} />
              ))}
              <View style={styles.boardGap} />
            </View>
            <View style={styles.boardRow}>
              <View style={styles.boardCol}>
                {left.map((letter) => (
                  <BoardLetter key={letter} letter={letter} used={usedLetters.has(letter)} disabled={isTileDisabled(letter)} locked={requiredStart === letter && input === requiredStart} onPress={() => addLetter(letter)} />
                ))}
              </View>
              <View style={styles.boardGap} />
              <View style={styles.boardCol}>
                {right.map((letter) => (
                  <BoardLetter key={letter} letter={letter} used={usedLetters.has(letter)} disabled={isTileDisabled(letter)} locked={requiredStart === letter && input === requiredStart} onPress={() => addLetter(letter)} />
                ))}
              </View>
            </View>
            <View style={styles.boardRow}>
              <View style={styles.boardGap} />
              {bottom.map((letter) => (
                <BoardLetter key={letter} letter={letter} used={usedLetters.has(letter)} disabled={isTileDisabled(letter)} locked={requiredStart === letter && input === requiredStart} onPress={() => addLetter(letter)} />
              ))}
              <View style={styles.boardGap} />
            </View>
          </View>

          <VideoText style={styles.statusLabel}>{state.status === "playing" ? (state.chain.length ? "Das nächste Wort beginnt mit dem letzten Buchstaben davor." : "Nutze alle zwölf Buchstaben.") : "Runde beendet."}</VideoText>

          {/* Current input */}
          <View style={styles.input}>
            {input ? <View style={styles.inputLetters}><View pointerEvents="none" style={styles.inputShade}><Image source={require("../../assets/background/text-shade.png")} resizeMode="stretch" style={styles.inputShadeImage} /></View>{Array.from(input).map((letter, index) => <View key={`${letter}-${index}`} style={styles.inputLetter}><Text style={[styles.inputText, styles.inputOnVideo]}>{letter.toLocaleUpperCase("de-DE")}</Text></View>)}</View> : <VideoText style={styles.inputPlaceholder}>Wort antippen</VideoText>}
          </View>

          {/* Feedback message */}
          {message ? <VideoText accessibilityLiveRegion="polite" style={styles.message}>{message}</VideoText> : <Text style={styles.message}>{""}</Text>}

          {/* Chain */}
          <View style={styles.chain}>
            {state.chain.length ? state.chain.map((word) => <VideoText key={word} style={styles.word}>{word.toLocaleUpperCase("de-DE")}</VideoText>) : <VideoText style={styles.empty}>Deine Wortkette erscheint hier.</VideoText>}
          </View>
        </View>
      </ScrollView>

      <ConfirmModal confirmLabel="Lösung zeigen" message="Die Runde zählt nicht als geschafft." onCancel={() => setRevealVisible(false)} onConfirm={reveal} title="Lösung anzeigen?" visible={revealVisible} />
      <GameResultModal
        achievement={achievement.achievement}
        actionLabel="Neuer Kasten"
        dateKey={dateKey}
        durationMs={elapsedSeconds * 1000}
        gameId={GAME_ID}
        message={resultMessage}
        onFeedback={(rating) => captureEvent(posthog, "game_feedback_submitted", { gameId: GAME_ID, dateKey, rating, outcome: state.status })}
        onHome={() => router.replace("/")}
        onNext={nextGame}
        onShare={() => captureEvent(posthog, "result_shared", { gameId: GAME_ID, dateKey, scope: "game", outcome: state.status })}
        onViewed={() => captureEvent(posthog, "result_viewed", { gameId: GAME_ID, dateKey, scope: "game", outcome: state.status, success: state.status === "won" })}
        outcome={state.status === "playing" ? undefined : state.status}
        shareText={buildSimpleShareText("Wortkasten", dateKey, state.status, `${state.chain.length} Wörter · ${progress}/12 Buchstaben`)}
        stats={[{ label: "Wörter", value: state.chain.length }, { label: "Minimum", value: puzzle.minimumMoves }, { label: "Zeit", value: `${elapsedSeconds} Sek.` }, { label: "Abdeckung", value: `${progress}/12` }]}
        solution={state.status === "won" ? playerChain : exampleChain}
        success={state.status === "won"}
        title={state.status === "won" ? "Kasten geknackt!" : "Aufgedeckt."}
        visible={resultVisible && state.status !== "playing"}
      />
      <HelpModal {...gameHelp.wortkasten} onClose={help.close} visible={help.visible} />
    </GameScreenFrame>
  );
}

function BoardLetter({ letter, used, disabled, locked, onPress }: { letter: string; used: boolean; disabled: boolean; locked: boolean; onPress: () => void }) {
  const progress = useSharedValue(used ? 1 : 0);
  const disabledProgress = useSharedValue(disabled ? 1 : 0);
  const lockedProgress = useSharedValue(locked ? 1 : 0);

  useEffect(() => { progress.value = withSpring(used ? 1 : 0, { damping: 18, stiffness: 220 }); }, [used, progress]);
  useEffect(() => { disabledProgress.value = withTiming(disabled ? 1 : 0, { duration: 200 }); }, [disabled, disabledProgress]);
  useEffect(() => { lockedProgress.value = withSpring(locked ? 1 : 0, { damping: 18, stiffness: 220 }); }, [locked, lockedProgress]);

  const style = useAnimatedStyle(() => {
    const bg = disabledProgress.value > 0.5 ? tokens.surface.subdued : (lockedProgress.value > 0.5 ? tokens.color.secondary : interpolateColor(progress.value, [0, 1], [tokens.surface.tile, tokens.color.success]));
    return {
      backgroundColor: bg,
      opacity: 0.4 + 0.6 * (1 - disabledProgress.value),
      transform: [{ scale: 1 + progress.value * 0.06 + lockedProgress.value * 0.08 }],
    };
  });

  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={letter}>
      <Animated.View style={[styles.letter, style, disabled && styles.letterDisabled, locked && styles.letterLocked]}>
        <Text style={[styles.letterText, disabled && styles.letterTextMuted, locked && styles.letterTextLocked]}>{letter.toLocaleUpperCase("de-DE")}</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  inputShade: { position: "absolute", top: -tokens.space.sm, bottom: -tokens.space.sm, left: -tokens.space.xl, right: -tokens.space.xl },
  inputShadeImage: { width: "100%", height: "100%", opacity: 0.8 },
  inputOnVideo: { color: tokens.surface.raised, textShadowColor: tokens.color.shadow, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  scroller: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingBottom: tokens.space.md },
  wrap: { flex: 1, gap: tokens.space.sm, paddingHorizontal: tokens.space.md },
  boardRing: { alignSelf: "center", gap: 6, marginTop: tokens.space.sm, width: 252 },
  boardRow: { alignItems: "center", flexDirection: "row", gap: 6, minHeight: 46, width: "100%" },
  boardCol: { flexDirection: "column", gap: 6 },
  boardGap: { flex: 1 },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: tokens.space.sm, justifyContent: "center" },
   letter: { alignItems: "center", borderRadius: tokens.radius.tile, height: 46, justifyContent: "center", width: 46 },
   letterDisabled: { borderWidth: 1, borderColor: tokens.border.subtle },
   letterLocked: { borderWidth: 2, borderColor: tokens.color.primary },
  letterText: { color: tokens.color.ink, fontFamily: tokens.font.ui.semibold, fontSize: 25 },
  letterTextMuted: { color: tokens.color.muted },
   letterTextLocked: { color: tokens.color.primary, fontFamily: tokens.font.ui.semibold },
   statusLabel: { color: tokens.color.muted, fontFamily: tokens.font.ui.medium, fontSize: 13, lineHeight: 18, textAlign: "center", minHeight: 20, paddingTop: 2 },
   input: { alignItems: "center", minHeight: 44, justifyContent: "center" },
   inputLetters: { flexDirection: "row", gap: 5 },
   inputLetter: { borderBottomWidth: 4, borderBottomColor: tokens.color.primary, minWidth: 30, paddingBottom: 2 },
   inputText: { color: tokens.color.ink, fontFamily: tokens.font.ui.semibold, fontSize: 24, letterSpacing: 1, textAlign: "center" },
   inputPlaceholder: { color: tokens.color.muted, fontFamily: tokens.font.ui.medium, fontSize: 18 },
  inputLocked: { color: tokens.color.secondary },
  message: { color: tokens.color.muted, fontFamily: tokens.font.ui.medium, fontSize: 13, lineHeight: 18, textAlign: "center", minHeight: 20 },
  chain: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 7, justifyContent: "center", paddingTop: tokens.space.xs },
  word: { backgroundColor: tokens.surface.control, borderRadius: tokens.radius.control, color: tokens.color.ink, fontFamily: tokens.font.ui.semibold, paddingHorizontal: 9, paddingVertical: 6 },
  empty: { color: tokens.color.muted, fontFamily: tokens.font.ui.regular, paddingTop: tokens.space.sm },
});
