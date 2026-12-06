import { useLocalSearchParams, useRouter } from "expo-router";
import { usePostHog } from "posthog-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  FadeInDown,
  LinearTransition,
} from "react-native-reanimated";

import { ConfirmModal } from "@/components/ConfirmModal";
import { ContinueAfterLossModal } from "@/components/ContinueAfterLossModal";
import { captureEvent } from "@/analytics/events";
import { useGameStarted } from "@/analytics/useGameStarted";
import { useGameAnalyticsProgress } from "@/analytics/useGameAnalyticsProgress";
import { GameScreenFrame } from "@/components/GameScreenFrame";
import { GameResultModal } from "@/components/GameResultModal";
import { GrowingGuessBoard } from "@/components/GrowingGuessBoard";
import { HelpModal } from "@/components/HelpModal";
import { HintableLetterTile } from "@/components/HintableLetterTile";
import { ShakeView } from "@/components/ShakeView";
import { SmallGameAction } from "@/components/SmallGameAction";
import { getBerlinDateKey } from "@/daily/date";
import { useNextOpenDailyKniff } from "@/dailyKniffe/continuation";
import { tokens } from "@/design/tokens";
import { gameHelp } from "@/games/help";
import { useFirstGameHelp } from "@/games/useFirstGameHelp";
import { games } from "@/games/registry";
import {
  createNextWorttrefferGame,
  createScheduledWorttrefferGame,
  restoreWorttrefferPuzzle,
} from "@/games/worttreffer/daily";
import { getScheduledDailyPuzzle } from "@/dailyKniffe/schedule";
import {
  applyWorttrefferHint,
  getWorttrefferLetterStates,
  getWorttrefferRevealedLetters,
  revealWorttrefferSolution,
  submitWorttrefferGuess,
} from "@/games/worttreffer/engine";
import { WorttrefferState } from "@/games/worttreffer/types";
import { useFittedBoardMetrics } from "@/games/useFittedBoardMetrics";
import { getWordTileLayout } from "@/games/wordTileLayout";
import { useActiveTimer } from "@/hooks/useActiveTimer";
import { updateBadgeCount } from "@/notifications/badge";
import { scheduleDailyReminder } from "@/notifications/scheduler";
import { useHintWallet } from "@/hints/useHintWallet";
import { getHintPolicy, requestAdHint } from "@/hints/policy";
import {
  getStoredOfficialOutcome,
  isRestorableRound,
  loadProgress,
  loadProgressForGames,
  mergeCompletedStatus,
  resolveOfficialOutcome,
  saveProgress,
  type StoredProgress,
} from "@/storage/progress";
import { BucketPreset } from "@/games/wordBuckets";
import { getPreset, loadWordBucketSettings } from "@/storage/wordBuckets";
import { isFinishedGameStatus, useGameRecorder } from "@/stats/recorder";
import { usePersonalBest } from "@/stats/usePersonalBest";
import { usePacksSettings } from "@/hooks/usePacksSettings";
import { buildMarkedGridShareText } from "@/games/share/grid";
import { rejectMessage } from "@/games/rejectMessages";
import { recordEasyRoundStart, useEasyRound } from "@/onboarding/easyRounds";

type WorttrefferGame = ReturnType<typeof createNextWorttrefferGame>;
type TileMark = "absent" | "present" | "correct";

const TILE_REVEAL_DELAY_MS = 120;
const TILE_REVEAL_DURATION_MS = 360;
const ROW_GAP = 6;
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function createEmptyInput(length: number) {
  return Array.from({ length }, () => "");
}

export default function WorttrefferScreen() {
  const router = useRouter();
  const posthog = usePostHog();
  const today = getBerlinDateKey();
  const params = useLocalSearchParams<{ dateKey?: string; scope?: "daily" | "daily_archive" }>();
  const dailyScope = params.scope === "daily" || params.scope === "daily_archive" ? params.scope : null;
  const requestedDateKey = typeof params.dateKey === "string" ? params.dateKey : today;
  const scheduledPuzzle = dailyScope ? getScheduledDailyPuzzle("worttreffer", requestedDateKey) : null;
  const progressScope = dailyScope ? "daily" : "free";
  const roundScope = dailyScope ?? "free";
  const stats = useGameRecorder();
  const completedAtRef = useRef<string | undefined>(undefined);
  const completedStatusRef = useRef<StoredProgress["status"] | undefined>(undefined);
  const officialOutcomeRef = useRef<StoredProgress["officialOutcome"] | undefined>(undefined);
  const [bucketPreset, setBucketPreset] = useState<BucketPreset>("klassisch");
  const { packs } = usePacksSettings();
  const [game, setGame] = useState<WorttrefferGame>(() => scheduledPuzzle
    ? createScheduledWorttrefferGame(requestedDateKey, scheduledPuzzle)
    : createNextWorttrefferGame(undefined, today, "klassisch"));

  useEffect(() => {
    loadWordBucketSettings().then((s) => setBucketPreset(getPreset(s)));
  }, []);
  const { dateKey, puzzle } = game;
  const personalBest = usePersonalBest(puzzle.id);
  const trackGameStarted = useGameStarted(posthog, "worttreffer", dateKey);
  const [state, setState] = useState<WorttrefferState>(game.state);
  useGameAnalyticsProgress("worttreffer", state.guesses.length);
  const [inputLetters, setInputLetters] = useState(() =>
    createEmptyInput(game.puzzle.wordLength),
  );
  const [cursorIndex, setCursorIndex] = useState(0);
  const [message, setMessage] = useState("");
  const [shakeTick, setShakeTick] = useState(0);
  const [giveUpVisible, setGiveUpVisible] = useState(false);
  const [resultVisible, setResultVisible] = useState(false);
  const [lossVisible, setLossVisible] = useState(false);
  const [continuedAfterLoss, setContinuedAfterLoss] = useState(false);
  const [progressLoaded, setProgressLoaded] = useState(false);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const { elapsedSeconds, reset: resetTimer } = useActiveTimer(state.status === "playing", finishedAt);
  const [revealingGuessIndex, setRevealingGuessIndex] = useState<number | null>(null);
  const revealDoneTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hintWallet = useHintWallet();
  const hintPolicy = getHintPolicy();
  const revealedLetters = getWorttrefferRevealedLetters(puzzle, state);
  const help = useFirstGameHelp({
    enabled: progressLoaded && state.status === "playing",
    gameId: "worttreffer",
    onAutomaticOpen: () => captureEvent(posthog, "help_opened", { gameId: "worttreffer", dateKey, source: "automatic" }),
  });

  useEffect(() => {
    return () => {
      if (revealDoneTimeoutRef.current) clearTimeout(revealDoneTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    captureEvent(posthog, "screen_viewed", { screen: "worttreffer", params: { dateKey } });
  }, [dateKey, posthog]);

  useEffect(() => {
    Promise.all([loadProgress<WorttrefferState>("worttreffer", requestedDateKey, progressScope), dailyScope ? Promise.resolve(false) : useEasyRound("worttreffer")]).then(([progress, easy]) => {
      completedAtRef.current = progress?.completedAt;
      completedStatusRef.current = progress?.completedStatus;
      officialOutcomeRef.current = undefined;
      setContinuedAfterLoss(false);
      const restoredPuzzle = dailyScope && scheduledPuzzle
        ? createScheduledWorttrefferGame(requestedDateKey, scheduledPuzzle).puzzle
        : restoreWorttrefferPuzzle(progress?.puzzle);
      if (restoredPuzzle && isRestorableRound(progress, restoredPuzzle.id)) {
        officialOutcomeRef.current = getStoredOfficialOutcome(progress);
        setContinuedAfterLoss(Boolean(progress.continuedAfterLoss && !progress.postLossCompletion));
        const nextGame = { dateKey: progress.dateKey, puzzle: restoredPuzzle, state: progress.state };
        setGame(nextGame);
        setState(progress.state);
        setInputLetters(createEmptyInput(nextGame.puzzle.wordLength));
        setCursorIndex(0);
      } else if (!dailyScope && easy) {
        const nextGame = createNextWorttrefferGame(undefined, today, "klassisch", undefined, true);
        setGame(nextGame);
        setState(nextGame.state);
        setInputLetters(createEmptyInput(nextGame.puzzle.wordLength));
      }
      setProgressLoaded(true);
    });
  }, [progressScope, requestedDateKey]);

  useEffect(() => {
    if (!progressLoaded) return;

    const officialOutcome = resolveOfficialOutcome(officialOutcomeRef.current, state.status, continuedAfterLoss);
    const completedAt = officialOutcome || state.status !== "playing" ? new Date().toISOString() : completedAtRef.current;
    const completedStatus = mergeCompletedStatus(completedStatusRef.current, officialOutcome ?? (state.status !== "playing" ? state.status : undefined));
    completedAtRef.current = completedAt;
    completedStatusRef.current = completedStatus;
    officialOutcomeRef.current = officialOutcome;
    saveProgress({
      gameId: "worttreffer",
      dateKey,
      scope: progressScope,
      completedStatus,
      puzzle,
      puzzleId: puzzle.id,
      puzzleVersion: puzzle.version,
      status: state.status,
      state,
      completedAt,
      officialOutcome,
      continuedAfterLoss,
      officialLossAttemptCount: continuedAfterLoss ? puzzle.maxAttempts : undefined,
      solvedAfterLoss: continuedAfterLoss && state.status === "won",
      postLossCompletion: continuedAfterLoss && state.status === "won" ? "solved" : continuedAfterLoss && state.status === "revealed" ? "revealed" : undefined,
    }).then(() => {
      if (dailyScope === "daily" && state.status !== "playing") scheduleDailyReminder().catch(() => {});
    });
  }, [continuedAfterLoss, dateKey, progressLoaded, puzzle, state]);

  useEffect(() => {
    if (state.status !== "playing" && dailyScope !== "daily_archive") {
        loadProgressForGames(
          games.map((g) => g.id),
          dateKey,
          progressScope,
        ).then((progress) => {
        updateBadgeCount(progress);
      });
    }
  }, [state.status, dateKey]);

  const canSubmit = inputLetters.every(Boolean) && state.status === "playing";
  const letterStates = getWorttrefferLetterStates(state);
  const tileLayout = getWordTileLayout(puzzle.wordLength);
  const board = useFittedBoardMetrics({
    maxAttempts: puzzle.maxAttempts,
    rowGap: ROW_GAP,
    tile: {
      minHeight: tileLayout.minHeight + (puzzle.wordLength >= 8 ? 4 : 6),
      fontSize: tileLayout.fontSize + (puzzle.wordLength >= 8 ? 1 : 2),
    },
  });
  const boardTileMinHeight = board.minHeight;
  const boardTileTextSize = board.fontSize;
  const visibleRows = state.guesses.length + (state.status === "playing" && revealingGuessIndex === null ? 1 : 0);
  const nextDailyKniffRoute = useNextOpenDailyKniff("worttreffer", dateKey, dailyScope === "daily" && state.status === "won" && officialOutcomeRef.current !== "lost");

  function addLetter(letter: string) {
    if (!progressLoaded || state.status !== "playing") return;
    startStats();
    setInputLetters((current) => current.map((item, index) => (index === cursorIndex ? letter : item)));
    setCursorIndex((current) => Math.min(current + 1, puzzle.wordLength - 1));
  }

  function backspace() {
    setInputLetters((current) => {
      if (current[cursorIndex]) {
        return current.map((item, index) => (index === cursorIndex ? "" : item));
      }
      const previousIndex = Math.max(cursorIndex - 1, 0);
      setCursorIndex(previousIndex);
      return current.map((item, index) => (index === previousIndex ? "" : item));
    });
  }

  async function useHint() {
    if (!progressLoaded || state.status !== "playing") return;
    // ad policy branch – later shows ad, today falls through to wallet check
    if (hintPolicy === "ads") {
      const ok = await requestAdHint();
      if (!ok) {
        captureEvent(posthog, "hint_unavailable", { gameId: "worttreffer", dateKey, reason: "ad_unavailable" });
        setMessage("Werbung gerade nicht verfügbar.");
        return;
      }
      // ad succeeded -> grant without wallet
      const next = applyWorttrefferHint(puzzle, state);
      if (next === state) {
        setMessage("Alle Buchstaben schon aufgedeckt.");
        return;
      }
      setState(next);
      startStats();
      stats.recordHint({ source: "ad", gameId: "worttreffer" });
      captureEvent(posthog, "hint_used", { gameId: "worttreffer", dateKey, source: "ad" });
      setMessage("Buchstabe aufgedeckt.");
      return;
    }

    if (!hintWallet.canConsume) {
      setMessage(
        `Keine Hinweise. Nächster Hinweis in ${Math.max(1, Math.ceil((hintWallet.nextHintInMs ?? 0) / 60_000))} Min.`,
      );
      return;
    }
    const next = applyWorttrefferHint(puzzle, state);
    if (next === state) {
      setMessage("Alle Buchstaben schon aufgedeckt.");
      return;
    }
    const consumed = await hintWallet.tryConsume();
    if (!consumed) {
      setMessage("Keine Hinweise verfügbar.");
      return;
    }
    setState(next);
    startStats();
    stats.recordHint({ source: "earned", gameId: "worttreffer", revealedCount: next.revealedIndices?.length });
    captureEvent(posthog, "hint_used", { gameId: "worttreffer", dateKey, source: "earned" });
    setMessage("Hinweis: Buchstabe aufgedeckt.");
  }

  function startStats() {
    if (!dailyScope) recordEasyRoundStart("worttreffer", puzzle.id);
    trackGameStarted(puzzle.id);
    stats.start({ gameId: "worttreffer", playDate: dateKey, roundScope, puzzleId: puzzle.id, gameVersion: puzzle.version, wordLength: puzzle.wordLength });
  }

  async function submit() {
    if (!progressLoaded) return;
    startStats();
    const result = submitWorttrefferGuess(puzzle, state, inputLetters.join(""), undefined, { ignoreAttemptLimit: continuedAfterLoss });

    if (revealDoneTimeoutRef.current) clearTimeout(revealDoneTimeoutRef.current);
    setState(result.state);
    setMessage(
      result.ok
        ? result.state.status === "won"
          ? "Getroffen!"
          : result.state.status === "lost"
            ? "Heute nicht getroffen."
            : ""
        : rejectMessage(result.reason),
    );
    if (result.ok) {
      stats.recordAcceptedGuess(result.guess.value, { marks: [...result.guess.marks] });
      const nextGuessIndex = result.state.guesses.length - 1;

      setRevealingGuessIndex(nextGuessIndex);
      setInputLetters(createEmptyInput(puzzle.wordLength));
      setCursorIndex(0);
    } else {
      stats.recordRejectedGuess(result.reason, inputLetters.join(""));
      setShakeTick((value) => value + 1);
    }
    if (result.ok && isFinishedGameStatus(result.state.status)) {
      const outcome = result.state.status;

      if (outcome === "lost") stats.finish("lost");
      else if (continuedAfterLoss && outcome === "won") stats.finishAfterLoss("solved");
      else stats.finish(outcome, outcome === "won" ? personalBest.check : undefined);
      if (continuedAfterLoss && outcome === "won") captureEvent(posthog, "game_solved_after_loss", { gameId: "worttreffer", dateKey, attempts: result.state.guesses.length });
      const revealDuration = puzzle.wordLength * TILE_REVEAL_DELAY_MS + TILE_REVEAL_DURATION_MS;

      revealDoneTimeoutRef.current = setTimeout(() => {
        setRevealingGuessIndex(null);
        setFinishedAt(Date.now());
        if (outcome === "lost") setLossVisible(true); else setResultVisible(true);
        captureEvent(posthog, "game_completed", {
          gameId: "worttreffer",
          dateKey,
          durationMs: elapsedSeconds * 1000,
          attempts: result.state.guesses.length,
          outcome,
          success: outcome === "won" && !continuedAfterLoss,
        });
      }, revealDuration);
    } else if (result.ok) {
      const revealDuration = puzzle.wordLength * TILE_REVEAL_DELAY_MS + TILE_REVEAL_DURATION_MS;

      revealDoneTimeoutRef.current = setTimeout(() => {
        setRevealingGuessIndex(null);
      }, revealDuration);
    }
  }

  function reveal() {
    if (!progressLoaded) return;
    if (revealDoneTimeoutRef.current) clearTimeout(revealDoneTimeoutRef.current);
    startStats();
    if (continuedAfterLoss) stats.finishAfterLoss("revealed"); else stats.finish("revealed");
    captureEvent(posthog, "solution_revealed", { gameId: "worttreffer", dateKey, attempts: state.guesses.length });
    captureEvent(posthog, "game_completed", {
      gameId: "worttreffer",
      dateKey,
      durationMs: elapsedSeconds * 1000,
      attempts: state.guesses.length,
      outcome: "revealed",
      success: false,
    });
    setRevealingGuessIndex(null);
    setState((current) => revealWorttrefferSolution(current));
    setMessage("Lösung aufgedeckt.");
    setInputLetters(createEmptyInput(puzzle.wordLength));
    setCursorIndex(0);
    setGiveUpVisible(false);
    setFinishedAt(Date.now());
    setResultVisible(true);
  }

  function continueAfterLoss() {
    setState((current) => ({ ...current, status: "playing" }));
    setContinuedAfterLoss(true);
    setLossVisible(false);
    setFinishedAt(null);
    stats.continueAfterLoss(state.guesses.length);
    captureEvent(posthog, "game_continued_after_loss", { gameId: "worttreffer", dateKey, attempts: state.guesses.length });
  }

  async function startNextWord() {
    if (dailyScope) {
      router.replace((dailyScope === "daily_archive" ? "/tageskniffe-archiv" : "/") as never);
      return;
    }
    const nextGame = createNextWorttrefferGame(puzzle.answer, today, bucketPreset, packs, await useEasyRound("worttreffer"));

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
    resetTimer();
    setRevealingGuessIndex(null);
  }

  function resultTitle() {
    if (state.status === "won") return "Stark getroffen.";
    if (state.status === "lost") return "Heute nicht getroffen.";

    return "Aufgelöst.";
  }

  function goBack() {
    if (state.status === "playing" && state.guesses.length > 0) {
      captureEvent(posthog, "game_abandoned", { gameId: "worttreffer", dateKey, attempts: state.guesses.length });
    }
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  const hintDisabled = state.status !== "playing" || (hintPolicy !== "ads" && !hintWallet.canConsume);
   const hintLabel = hintPolicy === "ads" ? "💡 Hinweis (Werbung)" : `💡 Hinweis (${hintWallet.wallet.balance}/3)`;

  return (
    <GameScreenFrame
      contentScroll
      onContentLayout={board.onContentLayout}
      actions={
          <View style={{ flexDirection: "row", flexShrink: 1, flexWrap: "wrap", gap: tokens.space.sm, alignItems: "center", justifyContent: "center" }}>
          {state.status === "playing" ? (
            <SmallGameAction disabled={hintDisabled} label={hintLabel} onPress={useHint} />
          ) : null}
          {state.status === "playing" && !dailyScope ? <SmallGameAction label="Lösung anzeigen" onPress={() => setGiveUpVisible(true)} variant="reveal" /> : null}
        </View>
      }
      keyboard={{
        disabled: state.status !== "playing",
        letterStates,
        onBackspace: backspace,
        onLetter: addLetter,
        onSubmit: submit,
        submitDisabled: !canSubmit,
      }}
      onBack={goBack}
      onHelp={() => {
        captureEvent(posthog, "help_opened", { gameId: "worttreffer", dateKey, source: "manual" });
        help.open();
      }}
       progressLabel={continuedAfterLoss ? `${state.guesses.length} Versuche · frei` : `${state.guesses.length}/${puzzle.maxAttempts} Versuche`}
      subtitle={`${puzzle.wordLength} Buchstaben`}
      title="Worttreffer"
    >
      <View style={styles.wrap}>
        <GrowingGuessBoard maxRows={puzzle.maxAttempts} rowGap={ROW_GAP} rowMinHeight={boardTileMinHeight}>
          {Array.from({ length: visibleRows }).map((_, rowIndex) => {
            const guess = state.guesses[rowIndex];
            const inputRow = state.status === "playing" && rowIndex === state.guesses.length;
            const letters = guess ? Array.from(guess.value) : inputRow ? inputLetters : createEmptyInput(puzzle.wordLength);

            const rowContent = (
              <Animated.View
                entering={FadeInDown.duration(tokens.motion.quick)}
                key={rowIndex}
                layout={LinearTransition.springify().damping(16)}
                style={[styles.tileRow, { gap: tileLayout.gap }]}
              >
                {letters.map((letter, letterIndex) => {
                  const mark = guess?.marks[letterIndex];
                  const placeholder = inputRow && !letter ? revealedLetters[letterIndex] : null;

                  return (
                    <HintableLetterTile
                      accessibilityLabel={letter || placeholder ? `Buchstabe ${(letter || placeholder || "").toLocaleUpperCase("de-DE")}` : "Leeres Eingabefeld"}
                      disabled={
                        Boolean(guess) ||
                        !inputRow ||
                        state.status !== "playing"
                      }
                      key={`${rowIndex}-${letterIndex}`}
                      letter={letter}
                      mark={mark}
                      minHeight={boardTileMinHeight}
                      onPress={() => setCursorIndex(letterIndex)}
                      placeholder={placeholder}
                      revealDelay={letterIndex * TILE_REVEAL_DELAY_MS}
                      revealDuration={TILE_REVEAL_DURATION_MS}
                      revealing={Boolean(mark) && rowIndex === revealingGuessIndex}
                      selected={inputRow && !guess && letterIndex === cursorIndex}
                      textSize={boardTileTextSize}
                    />
                  );
                })}
              </Animated.View>
            );

            if (inputRow) {
              return (
                <ShakeView key={rowIndex} trigger={shakeTick}>
                  {rowContent}
                </ShakeView>
              );
            }

            return rowContent;
          })}
        </GrowingGuessBoard>

      </View>
      <ConfirmModal
        confirmLabel="Lösung zeigen"
        message="Die Runde wird beendet und zählt nicht als gewonnen."
        onCancel={() => setGiveUpVisible(false)}
        onConfirm={reveal}
        title="Lösung anzeigen?"
        visible={giveUpVisible}
      />
      <ContinueAfterLossModal onContinue={continueAfterLoss} onGiveUp={reveal} showGiveUp={!dailyScope} visible={lossVisible} />
      <GameResultModal
        personalBest={personalBest.best}
        attempts={state.guesses.length}
        dateKey={dateKey}
        durationMs={elapsedSeconds * 1000}
        gameId="worttreffer"
        guesses={state.guesses.map((guess) => guess.value)}
        message={
          state.status === "won"
            ? "Wort gefunden."
            : "Die Lösung wird angezeigt."
        }
        onFeedback={(rating) => captureEvent(posthog, "game_feedback_submitted", { gameId: "worttreffer", dateKey, rating, outcome: state.status })}
        onHome={() => router.replace("/")}
        actionLabel={nextDailyKniffRoute ? "Nächster Tageskniff" : undefined}
        onNext={() => {
          setResultVisible(false);

          if (nextDailyKniffRoute) setTimeout(() => router.replace(nextDailyKniffRoute as never), 0);
          else startNextWord();
        }}
        onShare={() => captureEvent(posthog, "result_shared", { gameId: "worttreffer", dateKey, scope: "game", outcome: state.status })}
        onViewed={() => captureEvent(posthog, "result_viewed", { gameId: "worttreffer", dateKey, scope: "game", outcome: state.status, success: state.status === "won" })}
        outcome={state.status === "playing" ? undefined : state.status}
        shareRows={state.guesses.map((guess) => ({ guess: guess.value, marks: guess.marks }))}
        shareText={buildMarkedGridShareText("Worttreffer", dateKey, state.status, state.guesses.map((guess) => ({ guess: guess.value, marks: guess.marks })), puzzle.answer)}
        solution={puzzle.answer}
        success={state.status === "won"}
        stats={[
          { label: "Versuche", value: state.guesses.length },
          { label: "Zeit", value: `${elapsedSeconds} Sek.` },
        ]}
        title={resultTitle()}
        visible={resultVisible && state.status !== "playing"}
      />
      <HelpModal
        {...gameHelp.worttreffer}
        onClose={help.close}
        visible={help.visible}
      />
    </GameScreenFrame>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, gap: tokens.space.sm },
  tileRow: { flexDirection: "row" },
  message: {
    color: tokens.color.muted,
    ...tokens.typography.uiBody,
    textAlign: "center",
  },
  hiddenMessage: { opacity: 0 },
});
