import { useRouter } from "expo-router";
import { usePostHog } from "posthog-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, LinearTransition, interpolate, interpolateColor, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

import { captureEvent } from "@/analytics/events";
import { useGameStarted } from "@/analytics/useGameStarted";
import { useGameAnalyticsProgress } from "@/analytics/useGameAnalyticsProgress";
import { ConfirmModal } from "@/components/ConfirmModal";
import { ContinueAfterLossModal } from "@/components/ContinueAfterLossModal";
import { GameResultModal } from "@/components/GameResultModal";
import { GameScreenFrame } from "@/components/GameScreenFrame";
import { GrowingGuessBoard } from "@/components/GrowingGuessBoard";
import { HelpModal } from "@/components/HelpModal";
import { ShakeView } from "@/components/ShakeView";
import { SmallGameAction } from "@/components/SmallGameAction";
import { getBerlinDateKey } from "@/daily/date";
import { useNextOpenDailyKniff } from "@/dailyKniffe/continuation";
import { tokens } from "@/design/tokens";
import { gameHelp } from "@/games/help";
import { useFirstGameHelp } from "@/games/useFirstGameHelp";
import { games } from "@/games/registry";
import { BucketPreset } from "@/games/wordBuckets";
import { createNextWortschmelzeGame, restoreWortschmelzePuzzle } from "@/games/wortschmelze/daily";
import { submitWortschmelzeGuess } from "@/games/wortschmelze/engine";
import {
  getWortschmelzeGuessMetrics,
  getWortschmelzeHintMetrics,
  getWortschmelzeRejectMetrics,
  type WortschmelzeHintSource,
} from "@/games/wortschmelze/stats";
import type { WortschmelzeState } from "@/games/wortschmelze/types";
import { applyWorttrefferHint, getWorttrefferLetterStates, getWorttrefferRevealedLetters, revealWorttrefferSolution } from "@/games/worttreffer/engine";
import { useFittedBoardMetrics } from "@/games/useFittedBoardMetrics";
import { getWordTileLayout } from "@/games/wordTileLayout";
import { useActiveTimer } from "@/hooks/useActiveTimer";
import { updateBadgeCount } from "@/notifications/badge";
import { scheduleDailyReminder } from "@/notifications/scheduler";
import { getStoredOfficialOutcome, isRestorableRound, loadProgress, loadProgressForGames, mergeCompletedStatus, resolveOfficialOutcome, saveProgress, type StoredProgress } from "@/storage/progress";
import { getPreset, loadWordBucketSettings } from "@/storage/wordBuckets";
import { isFinishedGameStatus, useGameRecorder } from "@/stats/recorder";
import { usePersonalBest } from "@/stats/usePersonalBest";
import { buildMarkedGridShareText } from "@/games/share/grid";
import { rejectMessage } from "@/games/rejectMessages";
import { getHintPolicy, requestAdHint } from "@/hints/policy";
import { useHintWallet } from "@/hints/useHintWallet";

type WortschmelzeGame = ReturnType<typeof createNextWortschmelzeGame>;
type TileMark = "absent" | "present" | "correct";

const GAME_ID = "wortschmelze";
const TILE_REVEAL_DELAY_MS = 100;
const TILE_REVEAL_DURATION_MS = 320;
const ROW_GAP = 6;
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function createEmptyInput(length: number) {
  return Array.from({ length }, () => "");
}

export default function WortschmelzeScreen() {
  const router = useRouter();
  const posthog = usePostHog();
  const today = getBerlinDateKey();
  const stats = useGameRecorder();
  const hintWallet = useHintWallet();
  const hintPolicy = getHintPolicy();
  const completedAtRef = useRef<string | undefined>(undefined);
  const completedStatusRef = useRef<StoredProgress["status"] | undefined>(undefined);
  const officialOutcomeRef = useRef<StoredProgress["officialOutcome"] | undefined>(undefined);
  const revealDoneTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [bucketPreset, setBucketPreset] = useState<BucketPreset>("klassisch");
  const [game, setGame] = useState<WortschmelzeGame>(() => createNextWortschmelzeGame(undefined, today, "klassisch"));
  const { dateKey, puzzle } = game;
  const personalBest = usePersonalBest(puzzle.id);
  const trackGameStarted = useGameStarted(posthog, GAME_ID, dateKey);
  const [state, setState] = useState<WortschmelzeState>(game.state);
  useGameAnalyticsProgress(GAME_ID, state.guesses.length);
  const [inputLetters, setInputLetters] = useState(() => createEmptyInput(game.puzzle.wordLength));
  const [cursorIndex, setCursorIndex] = useState(0);
  const [message, setMessage] = useState("");
  const [shakeTick, setShakeTick] = useState(0);
  const [giveUpVisible, setGiveUpVisible] = useState(false);
  const [resultVisible, setResultVisible] = useState(false);
  const [lossVisible, setLossVisible] = useState(false);
  const [continuedAfterLoss, setContinuedAfterLoss] = useState(false);
  const [progressLoaded, setProgressLoaded] = useState(false);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const [revealingGuessIndex, setRevealingGuessIndex] = useState<number | null>(null);
  const { elapsedSeconds, reset: resetTimer } = useActiveTimer(state.status === "playing", finishedAt);
  const nextDailyKniffRoute = useNextOpenDailyKniff(GAME_ID, dateKey, state.status === "won" && officialOutcomeRef.current !== "lost");
  const help = useFirstGameHelp({
    enabled: progressLoaded && state.status === "playing",
    gameId: GAME_ID,
    onAutomaticOpen: () => captureEvent(posthog, "help_opened", { gameId: GAME_ID, dateKey, source: "automatic" }),
  });

  useEffect(() => {
    loadWordBucketSettings().then((settings) => setBucketPreset(getPreset(settings)));
    return () => {
      if (revealDoneTimeoutRef.current) clearTimeout(revealDoneTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    captureEvent(posthog, "screen_viewed", { screen: GAME_ID, params: { dateKey } });
  }, [dateKey, posthog]);

  useEffect(() => {
    loadProgress<WortschmelzeState>(GAME_ID, today).then((progress) => {
      completedAtRef.current = progress?.completedAt;
      completedStatusRef.current = progress?.completedStatus;
      officialOutcomeRef.current = undefined;
      setContinuedAfterLoss(false);
      const restoredPuzzle = restoreWortschmelzePuzzle(progress?.puzzle);
      if (restoredPuzzle && isRestorableRound(progress, restoredPuzzle.id)) {
        officialOutcomeRef.current = getStoredOfficialOutcome(progress);
        setContinuedAfterLoss(Boolean(progress.continuedAfterLoss && !progress.postLossCompletion));
        const nextGame = { dateKey: progress.dateKey, puzzle: restoredPuzzle, state: progress.state };
        setGame(nextGame);
        setState(progress.state);
        setInputLetters(createEmptyInput(nextGame.puzzle.wordLength));
        setCursorIndex(0);
      }
      setProgressLoaded(true);
    });
  }, [today]);

  useEffect(() => {
    if (!progressLoaded) return;
    const officialOutcome = resolveOfficialOutcome(officialOutcomeRef.current, state.status, continuedAfterLoss);
    const completedAt = officialOutcome || state.status !== "playing" ? new Date().toISOString() : completedAtRef.current;
    const completedStatus = mergeCompletedStatus(completedStatusRef.current, officialOutcome ?? (state.status !== "playing" ? state.status : undefined));
    completedAtRef.current = completedAt;
    completedStatusRef.current = completedStatus;
    officialOutcomeRef.current = officialOutcome;
    saveProgress({ gameId: GAME_ID, dateKey, completedStatus, puzzle, puzzleId: puzzle.id, puzzleVersion: puzzle.version, status: state.status, state, completedAt, officialOutcome, continuedAfterLoss, officialLossAttemptCount: continuedAfterLoss ? puzzle.maxAttempts : undefined, solvedAfterLoss: continuedAfterLoss && state.status === "won", postLossCompletion: continuedAfterLoss && state.status === "won" ? "solved" : continuedAfterLoss && state.status === "revealed" ? "revealed" : undefined });
  }, [continuedAfterLoss, dateKey, progressLoaded, puzzle, state]);

  useEffect(() => {
    if (state.status !== "playing") loadProgressForGames(games.map((game) => game.id), dateKey).then((progress) => {
      updateBadgeCount(progress);
      scheduleDailyReminder().catch(() => {});
    });
  }, [dateKey, state.status]);

  const canSubmit = inputLetters.every(Boolean) && state.status === "playing";
  const letterStates = getWorttrefferLetterStates(state);
  const revealedLetters = getWorttrefferRevealedLetters(puzzle, state);
  const tileLayout = getWordTileLayout(puzzle.wordLength);
  const board = useFittedBoardMetrics({
    maxAttempts: puzzle.maxAttempts,
    rowGap: ROW_GAP,
    tile: { minHeight: tileLayout.minHeight + 4, fontSize: tileLayout.fontSize + 1 },
  });
  const boardTileMinHeight = board.minHeight;
  const boardTileTextSize = board.fontSize;
  const visibleRows = state.guesses.length + (state.status === "playing" && revealingGuessIndex === null ? 1 : 0);
  const hintDisabled = state.status !== "playing" || (hintPolicy !== "ads" && !hintWallet.canConsume);
  const hintLabel = hintPolicy === "ads" ? "💡 Hinweis (Werbung)" : `💡 Hinweis (${hintWallet.wallet.balance}/3)`;

  function addLetter(letter: string) {
    if (!progressLoaded || state.status !== "playing") return;
    startStats();
    setInputLetters((current) => current.map((item, index) => (index === cursorIndex ? letter : item)));
    setCursorIndex((current) => Math.min(current + 1, puzzle.wordLength - 1));
  }

  function backspace() {
    setInputLetters((current) => {
      if (current[cursorIndex]) return current.map((item, index) => (index === cursorIndex ? "" : item));
      const previousIndex = Math.max(cursorIndex - 1, 0);
      setCursorIndex(previousIndex);
      return current.map((item, index) => (index === previousIndex ? "" : item));
    });
  }

  async function useHint() {
    if (state.status !== "playing") return;
    const next = applyWorttrefferHint(puzzle, state);
    if (next === state) {
      setMessage("Alle Buchstaben schon aufgedeckt.");
      return;
    }

    let source: WortschmelzeHintSource = "earned";
    if (hintPolicy === "ads") {
      const ok = await requestAdHint();
      if (!ok) {
        captureEvent(posthog, "hint_unavailable", { gameId: GAME_ID, dateKey, reason: "ad_unavailable" });
        setMessage("Werbung gerade nicht verfügbar.");
        return;
      }
      source = "ad";
    } else {
      const consumed = await hintWallet.tryConsume();
      if (!consumed) {
        setMessage("Keine Hinweise verfügbar.");
        return;
      }
    }

    startStats();
    setState(next);
    stats.recordHint(getWortschmelzeHintMetrics(puzzle, next, source));
    captureEvent(posthog, "hint_used", { gameId: GAME_ID, dateKey, source });
    setMessage("Hinweis: Buchstabe aufgedeckt.");
  }

  function startStats() {
    trackGameStarted(puzzle.id);
    stats.start({ gameId: GAME_ID, playDate: dateKey, puzzleId: puzzle.id, gameVersion: puzzle.version, wordLength: puzzle.wordLength });
  }

  function submit() {
    startStats();
    const result = submitWortschmelzeGuess(puzzle, state, inputLetters.join(""), { ignoreAttemptLimit: continuedAfterLoss });
    if (revealDoneTimeoutRef.current) clearTimeout(revealDoneTimeoutRef.current);
    setState(result.state);
    setMessage(result.ok ? result.state.status === "won" ? "Verschmolzen!" : result.state.status === "lost" ? "Heute nicht geschmolzen." : "" : rejectMessage(result.reason));

    if (!result.ok) {
      stats.recordRejectedGuess(result.reason, inputLetters.join(""), getWortschmelzeRejectMetrics(puzzle, state, result.code, inputLetters.join("")));
      setShakeTick((value) => value + 1);
      return;
    }

    stats.recordAcceptedGuess(result.guess.value, getWortschmelzeGuessMetrics(puzzle, result.state, result.guess));
    const nextGuessIndex = result.state.guesses.length - 1;
    setRevealingGuessIndex(nextGuessIndex);
    setInputLetters(createEmptyInput(puzzle.wordLength));
    setCursorIndex(0);

    const revealDuration = puzzle.wordLength * TILE_REVEAL_DELAY_MS + TILE_REVEAL_DURATION_MS;
    revealDoneTimeoutRef.current = setTimeout(() => {
      setRevealingGuessIndex(null);
      if (result.state.status === "lost") {
        stats.finish("lost");
        setFinishedAt(Date.now());
        setLossVisible(true);
        captureEvent(posthog, "game_completed", { gameId: GAME_ID, dateKey, durationMs: elapsedSeconds * 1000, attempts: result.state.guesses.length, outcome: "lost", success: false });
      } else if (isFinishedGameStatus(result.state.status)) {
        if (continuedAfterLoss && result.state.status === "won") stats.finishAfterLoss("solved"); else stats.finish(result.state.status, result.state.status === "won" ? personalBest.check : undefined);
        if (result.state.status === "won") {
          if (continuedAfterLoss) captureEvent(posthog, "game_solved_after_loss", { gameId: GAME_ID, dateKey, attempts: result.state.guesses.length });
        }
        setFinishedAt(Date.now());
        setResultVisible(true);
        captureEvent(posthog, "game_completed", { gameId: GAME_ID, dateKey, durationMs: elapsedSeconds * 1000, attempts: result.state.guesses.length, outcome: result.state.status, success: result.state.status === "won" && !continuedAfterLoss });
      }
    }, revealDuration);
  }

  function reveal() {
    if (revealDoneTimeoutRef.current) clearTimeout(revealDoneTimeoutRef.current);
    startStats();
    if (continuedAfterLoss) stats.finishAfterLoss("revealed"); else stats.finish("revealed");
    captureEvent(posthog, "solution_revealed", { gameId: GAME_ID, dateKey, attempts: state.guesses.length });
    captureEvent(posthog, "game_completed", { gameId: GAME_ID, dateKey, durationMs: elapsedSeconds * 1000, attempts: state.guesses.length, outcome: "revealed", success: false });
    setState((current) => revealWorttrefferSolution(current));
    setMessage("Lösung aufgedeckt.");
    setInputLetters(createEmptyInput(puzzle.wordLength));
    setCursorIndex(0);
    setGiveUpVisible(false);
    setFinishedAt(Date.now());
    setResultVisible(true);
    setRevealingGuessIndex(null);
  }

  function continueAfterLoss() {
    setState((current) => ({ ...current, status: "playing" }));
    setContinuedAfterLoss(true);
    setLossVisible(false);
    setFinishedAt(null);
    stats.continueAfterLoss(state.guesses.length);
    captureEvent(posthog, "game_continued_after_loss", { gameId: GAME_ID, dateKey, attempts: state.guesses.length });
  }

  function startNextWord() {
    const nextGame = createNextWortschmelzeGame(puzzle.answer, today, bucketPreset);
    if (revealDoneTimeoutRef.current) clearTimeout(revealDoneTimeoutRef.current);
    officialOutcomeRef.current = undefined;
    setGame(nextGame);
    setState(nextGame.state);
    setInputLetters(createEmptyInput(nextGame.puzzle.wordLength));
    setCursorIndex(0);
    setMessage("");
    setResultVisible(false);
    setLossVisible(false);
    setContinuedAfterLoss(false);
    setFinishedAt(null);
    setProgressLoaded(true);
    setRevealingGuessIndex(null);
    resetTimer();
  }

  function goBack() {
    if (state.status === "playing" && state.guesses.length > 0) {
      captureEvent(posthog, "game_abandoned", { gameId: GAME_ID, dateKey, attempts: state.guesses.length });
    }
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  const solution = `${puzzle.left.toUpperCase()} + ${puzzle.right.toUpperCase()} = ${puzzle.answer.toUpperCase()}`;

  return (
    <GameScreenFrame
      contentScroll
      onContentLayout={board.onContentLayout}
      actions={state.status === "playing" ? (
        <View style={{ flexDirection: "row", flexShrink: 1, flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "center" }}>
          <SmallGameAction disabled={hintDisabled} label={hintLabel} onPress={useHint} />
          <SmallGameAction label="Lösung anzeigen" onPress={() => setGiveUpVisible(true)} variant="reveal" />
        </View>
      ) : null}
      keyboard={{ disabled: state.status !== "playing", letterStates, onBackspace: backspace, onLetter: addLetter, onSubmit: submit, submitDisabled: !canSubmit }}
      onBack={goBack}
      onHelp={() => {
        captureEvent(posthog, "help_opened", { gameId: GAME_ID, dateKey, source: "manual" });
        help.open();
      }}
       progressLabel={continuedAfterLoss ? `${state.guesses.length} Versuche · frei` : `${state.guesses.length}/${puzzle.maxAttempts} Versuche`}
      subtitle="5+5 → 8 Buchstaben"
      title="Wortschmelze"
    >
      <View style={styles.wrap}>
        <GrowingGuessBoard maxRows={puzzle.maxAttempts} rowGap={ROW_GAP} rowMinHeight={boardTileMinHeight}>
          {Array.from({ length: visibleRows }).map((_, rowIndex) => {
            const guess = state.guesses[rowIndex];
            const inputRow = state.status === "playing" && rowIndex === state.guesses.length;
            const letters = guess ? Array.from(guess.value) : inputRow ? inputLetters : createEmptyInput(puzzle.wordLength);
            const rowContent = (
              <Animated.View entering={FadeInDown.duration(tokens.motion.quick)} key={rowIndex} layout={LinearTransition.springify().damping(16)} style={[styles.tileRow, { gap: tileLayout.gap }]}> 
                {letters.map((letter, letterIndex) => {
                  const mark = guess?.marks[letterIndex];
                  const placeholder = inputRow && !letter ? revealedLetters[letterIndex] : null;
                  return (
                    <AnimatedWortschmelzeTile
                      disabled={Boolean(guess) || !inputRow || state.status !== "playing"}
                      key={`${rowIndex}-${letterIndex}`}
                      letter={letter}
                      mark={mark}
                      minHeight={boardTileMinHeight}
                      onPress={() => setCursorIndex(letterIndex)}
                      placeholder={placeholder}
                      revealed={Boolean(mark) && rowIndex !== revealingGuessIndex}
                      revealDelay={letterIndex * TILE_REVEAL_DELAY_MS}
                      revealing={Boolean(mark) && rowIndex === revealingGuessIndex}
                      selected={inputRow && letterIndex === cursorIndex}
                      textSize={boardTileTextSize}
                    />
                  );
                })}
              </Animated.View>
            );
            return inputRow ? <ShakeView key={rowIndex} trigger={shakeTick}>{rowContent}</ShakeView> : rowContent;
          })}
        </GrowingGuessBoard>
      </View>
      <ConfirmModal confirmLabel="Lösung zeigen" message="Die Runde wird beendet und zählt nicht als gewonnen." onCancel={() => setGiveUpVisible(false)} onConfirm={reveal} title="Lösung anzeigen?" visible={giveUpVisible} />
      <ContinueAfterLossModal onContinue={continueAfterLoss} onGiveUp={reveal} visible={lossVisible} />
      <GameResultModal
        personalBest={personalBest.best}
        attempts={state.guesses.length}
        dateKey={dateKey}
        durationMs={elapsedSeconds * 1000}
        gameId={GAME_ID}
        guesses={state.guesses.map((guess) => guess.value)}
        message={state.status === "won" ? "Beide Wörter gefunden." : "Die Lösung wird angezeigt."}
        onFeedback={(rating) => captureEvent(posthog, "game_feedback_submitted", { gameId: GAME_ID, dateKey, rating, outcome: state.status })}
        onHome={() => router.replace("/")}
        actionLabel={nextDailyKniffRoute ? "Nächster Tageskniff" : undefined}
        onNext={() => {
          setResultVisible(false);

          if (nextDailyKniffRoute) setTimeout(() => router.replace(nextDailyKniffRoute as never), 0);
          else startNextWord();
        }}
        onShare={() => captureEvent(posthog, "result_shared", { gameId: GAME_ID, dateKey, scope: "game", outcome: state.status })}
        onViewed={() => captureEvent(posthog, "result_viewed", { gameId: GAME_ID, dateKey, scope: "game", outcome: state.status, success: state.status === "won" })}
        outcome={state.status === "playing" ? undefined : state.status}
        shareRows={state.guesses.map((guess) => ({ guess: guess.value, marks: guess.marks }))}
        shareText={buildMarkedGridShareText("Wortschmelze", dateKey, state.status, state.guesses.map((guess) => ({ guess: guess.value, marks: guess.marks })), solution)}
        solution={solution}
        success={state.status === "won"}
        stats={[{ label: "Versuche", value: state.guesses.length }, { label: "Zeit", value: `${elapsedSeconds} Sek.` }]}
        title={state.status === "won" ? "Gelöst!" : state.status === "lost" ? "Nicht gelöst." : "Aufgelöst."}
        visible={resultVisible && state.status !== "playing"}
      />
      <HelpModal {...gameHelp.wortschmelze} onClose={help.close} visible={help.visible} />
    </GameScreenFrame>
  );
}

type AnimatedWortschmelzeTileProps = {
  disabled: boolean;
  letter: string;
  mark?: TileMark;
  minHeight: number;
  onPress: () => void;
  placeholder?: string | null;
  revealed: boolean;
  revealDelay: number;
  revealing: boolean;
  selected: boolean;
  textSize: number;
};

function markColor(mark?: TileMark) {
  if (mark === "correct") return tokens.semantic.correct;
  if (mark === "present") return tokens.semantic.partial;
  if (mark === "absent") return tokens.semantic.eliminated;
  return tokens.surface.control;
}

function AnimatedWortschmelzeTile({ disabled, letter, mark, minHeight, onPress, placeholder, revealed, revealDelay, revealing, selected, textSize }: AnimatedWortschmelzeTileProps) {
  const targetColor = markColor(mark);
  const progress = useSharedValue(revealed ? 1 : 0);

  useEffect(() => {
    if (revealing) {
      progress.value = 0;
      progress.value = withDelay(revealDelay, withTiming(1, { duration: TILE_REVEAL_DURATION_MS }));
      return;
    }
    progress.value = revealed ? 1 : 0;
  }, [progress, revealDelay, revealed, revealing]);

  const tileStyle = useAnimatedStyle(() => {
    const baseBorder = selected ? tokens.color.primary : tokens.color.line;
    const baseBg = selected ? tokens.color.primaryLight : tokens.surface.control;
    return {
      backgroundColor: interpolateColor(progress.value, [0, 0.5, 1], [baseBg, baseBg, targetColor]),
      borderColor: interpolateColor(progress.value, [0, 0.5, 1], [baseBorder, baseBorder, targetColor]),
      transform: [{ scaleY: interpolate(progress.value, [0, 0.5, 1], [1, 0.08, 1]) }],
    };
  });
  const textStyle = useAnimatedStyle(() => ({ color: interpolateColor(progress.value, [0, 0.5, 1], [tokens.color.ink, tokens.color.ink, mark ? "white" : tokens.color.ink]) }));

  return (
    <AnimatedPressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.tile, { minHeight }, tileStyle]}>
      <Animated.Text style={[styles.tileText, { fontSize: textSize, minWidth: 12, textAlign: "center" }, placeholder && !letter && styles.placeholderText, textStyle]}>{(letter || placeholder || "").trim().toLocaleUpperCase("de-DE")}</Animated.Text>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, gap: tokens.space.sm },
  tileRow: { flexDirection: "row" },
  tile: {
    alignItems: "center",
    backgroundColor: tokens.surface.control,
    borderColor: tokens.color.line,
    borderRadius: tokens.radius.sm,
    borderWidth: 2,
    flex: 1,
    justifyContent: "center",
    minWidth: 0,
  },
  tileText: { color: tokens.color.ink, ...tokens.typography.gameLetter },
  placeholderText: { color: tokens.color.muted, opacity: 0.45 },
  message: { color: tokens.color.muted, fontSize: tokens.type.body, textAlign: "center" },
  hiddenMessage: { opacity: 0 },
});
