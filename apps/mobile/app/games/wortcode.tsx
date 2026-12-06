import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import Animated, { FadeInDown, LinearTransition } from "react-native-reanimated";

import { captureEvent } from "@/analytics/events";
import { useGameStarted } from "@/analytics/useGameStarted";
import { useGameAnalyticsProgress } from "@/analytics/useGameAnalyticsProgress";
import { ConfirmModal } from "@/components/ConfirmModal";
import { ContinueAfterLossModal } from "@/components/ContinueAfterLossModal";
import { GameScreenFrame } from "@/components/GameScreenFrame";
import { GameResultModal } from "@/components/GameResultModal";
import { GrowingGuessBoard } from "@/components/GrowingGuessBoard";
import { HelpModal } from "@/components/HelpModal";
import { ShakeView } from "@/components/ShakeView";
import { SmallGameAction } from "@/components/SmallGameAction";
import type { KeyboardLetterState } from "@/components/WordKeyboard";
import { getBerlinDateKey } from "@/daily/date";
import { useNextOpenDailyKniff } from "@/dailyKniffe/continuation";
import { tokens } from "@/design/tokens";
import { buildSimpleShareText } from "@/games/share/grid";
import { gameHelp } from "@/games/help";
import { useFirstGameHelp } from "@/games/useFirstGameHelp";
import { games } from "@/games/registry";
import { createNextWortcodeGame, createScheduledWortcodeGame, restoreWortcodePuzzle } from "@/games/wortcode/daily";
import { getScheduledDailyPuzzle } from "@/dailyKniffe/schedule";
import {
  applyWortcodeHint,
  getWortcodeRevealedLetters,
  getWortcodeEffectiveMarks,
  revealWortcodeSolution,
  submitWortcodeGuess,
  toggleWortcodeLetterMark,
} from "@/games/wortcode/engine";
import { WortcodeLetterMark, WortcodeState } from "@/games/wortcode/types";
import { useFittedBoardMetrics } from "@/games/useFittedBoardMetrics";
import { getWordTileLayout } from "@/games/wordTileLayout";
import { useActiveTimer } from "@/hooks/useActiveTimer";
import { BucketPreset } from "@/games/wordBuckets";
import { getStoredOfficialOutcome, isRestorableRound, loadProgress, loadProgressForGames, mergeCompletedStatus, resolveOfficialOutcome, saveProgress, type StoredProgress } from "@/storage/progress";
import { getPreset, loadWordBucketSettings } from "@/storage/wordBuckets";
import { updateBadgeCount } from "@/notifications/badge";
import { scheduleDailyReminder } from "@/notifications/scheduler";
import { isFinishedGameStatus, useGameRecorder } from "@/stats/recorder";
import { usePersonalBest } from "@/stats/usePersonalBest";
import { rejectMessage } from "@/games/rejectMessages";
import { usePacksSettings } from "@/hooks/usePacksSettings";
import { useHintWallet } from "@/hints/useHintWallet";
import { getHintPolicy, requestAdHint } from "@/hints/policy";
import { usePostHog } from "posthog-react-native";
import { recordEasyRoundStart, useEasyRound } from "@/onboarding/easyRounds";

type WortcodeGame = ReturnType<typeof createNextWortcodeGame>;

const ROW_GAP = tokens.space.sm;

function createEmptyInput(length: number) {
  return Array.from({ length }, () => "");
}

export default function WortcodeScreen() {
  const router = useRouter();
  const today = getBerlinDateKey();
  const params = useLocalSearchParams<{ dateKey?: string; scope?: "daily" | "daily_archive" }>();
  const dailyScope = params.scope === "daily" || params.scope === "daily_archive" ? params.scope : null;
  const requestedDateKey = typeof params.dateKey === "string" ? params.dateKey : today;
  const scheduledPuzzle = dailyScope ? getScheduledDailyPuzzle("wortcode", requestedDateKey) : null;
  const progressScope = dailyScope ? "daily" : "free";
  const roundScope = dailyScope ?? "free";
  const stats = useGameRecorder();
  const completedAtRef = useRef<string | undefined>(undefined);
  const completedStatusRef = useRef<StoredProgress["status"] | undefined>(undefined);
  const officialOutcomeRef = useRef<StoredProgress["officialOutcome"] | undefined>(undefined);
  const [bucketPreset, setBucketPreset] = useState<BucketPreset>("klassisch");
  const { packs } = usePacksSettings();
  const [game, setGame] = useState<WortcodeGame>(() => scheduledPuzzle
    ? createScheduledWortcodeGame(requestedDateKey, scheduledPuzzle)
    : createNextWortcodeGame(undefined, today, "klassisch"));

  useEffect(() => {
    loadWordBucketSettings().then((s) => setBucketPreset(getPreset(s)));
  }, []);
  const { dateKey, puzzle } = game;
  const personalBest = usePersonalBest(puzzle.id);
  const [state, setState] = useState<WortcodeState>(game.state);
  useGameAnalyticsProgress("wortcode", state.guesses.length);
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
  const { elapsedSeconds, reset: resetTimer } = useActiveTimer(state.status === "playing", finishedAt);
  const nextDailyKniffRoute = useNextOpenDailyKniff("wortcode", dateKey, dailyScope === "daily" && state.status === "won" && officialOutcomeRef.current !== "lost");
  const posthog = usePostHog();
  const trackGameStarted = useGameStarted(posthog, "wortcode", dateKey);
  const hintWallet = useHintWallet();
  const hintPolicy = getHintPolicy();
  const revealedLetters = getWortcodeRevealedLetters(puzzle, state);
  const help = useFirstGameHelp({
    enabled: progressLoaded && state.status === "playing",
    gameId: "wortcode",
    onAutomaticOpen: () => captureEvent(posthog, "help_opened", { gameId: "wortcode", dateKey, source: "automatic" }),
  });

  useEffect(() => {
    captureEvent(posthog, "screen_viewed", { screen: "wortcode", params: { dateKey } });
  }, [dateKey, posthog]);

  useEffect(() => {
    Promise.all([loadProgress<WortcodeState>("wortcode", requestedDateKey, progressScope), dailyScope ? Promise.resolve(false) : useEasyRound("wortcode")]).then(([progress, easy]) => {
      completedAtRef.current = progress?.completedAt;
      completedStatusRef.current = progress?.completedStatus;
      officialOutcomeRef.current = undefined;
      setContinuedAfterLoss(false);
      const restoredPuzzle = dailyScope && scheduledPuzzle
        ? createScheduledWortcodeGame(requestedDateKey, scheduledPuzzle).puzzle
        : restoreWortcodePuzzle(progress?.puzzle);
      if (restoredPuzzle && isRestorableRound(progress, restoredPuzzle.id)) {
        officialOutcomeRef.current = getStoredOfficialOutcome(progress);
        setContinuedAfterLoss(Boolean(progress.continuedAfterLoss && !progress.postLossCompletion));
        const nextGame = { dateKey: progress.dateKey, puzzle: restoredPuzzle, state: progress.state };
        setGame(nextGame);
        setState(progress.state);
        setInputLetters(createEmptyInput(nextGame.puzzle.wordLength));
        setCursorIndex(0);
      } else if (!dailyScope && easy) {
        const nextGame = createNextWortcodeGame(undefined, today, "klassisch", undefined, true);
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
      gameId: "wortcode",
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
      postLossCompletion: continuedAfterLoss && state.status === "won" ? "solved" : state.status === "revealed" && continuedAfterLoss ? "revealed" : undefined,
    }).then(() => {
      if (dailyScope === "daily" && state.status !== "playing") scheduleDailyReminder().catch(() => {});
    });
  }, [continuedAfterLoss, dateKey, progressLoaded, puzzle, state]);

  useEffect(() => {
    if (state.status !== "playing" && dailyScope !== "daily_archive") {
      loadProgressForGames(games.map((g) => g.id), dateKey, progressScope).then((progress) => {
        updateBadgeCount(progress);
      });
    }
  }, [state.status, dateKey]);

  const canSubmit = inputLetters.every(Boolean) && state.status === "playing";
  const tileLayout = getWordTileLayout(puzzle.wordLength);
  const board = useFittedBoardMetrics({
    maxAttempts: puzzle.maxAttempts,
    reservedHeight: tokens.space.md * 2,
    rowGap: ROW_GAP,
    tile: { minHeight: tileLayout.minHeight, fontSize: tileLayout.fontSize - 4 },
  });
  const effectiveMarks = getWortcodeEffectiveMarks(state);
  const letterStates = getLetterStates(effectiveMarks, state);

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
    if (hintPolicy === "ads") {
      const ok = await requestAdHint();
      if (!ok) {
        captureEvent(posthog, "hint_unavailable", { gameId: "wortcode", dateKey, reason: "ad_unavailable" });
        setMessage("Werbung gerade nicht verfügbar.");
        return;
      }
      const next = applyWortcodeHint(puzzle, state);
      if (next === state) { setMessage("Alle Buchstaben schon aufgedeckt."); return; }
      setState(next);
      startStats();
      stats.recordHint({ source: "ad", gameId: "wortcode" });
      captureEvent(posthog, "hint_used", { gameId: "wortcode", dateKey, source: "ad" });
      setMessage("Buchstabe aufgedeckt.");
      return;
    }
    if (!hintWallet.canConsume) {
      setMessage(`Keine Hinweise. Nächster Hinweis in ${Math.max(1, Math.ceil((hintWallet.nextHintInMs ?? 0) / 60_000))} Min.`);
      return;
    }
    const next = applyWortcodeHint(puzzle, state);
    if (next === state) { setMessage("Alle Buchstaben schon aufgedeckt."); return; }
    const consumed = await hintWallet.tryConsume();
    if (!consumed) { setMessage("Keine Hinweise verfügbar."); return; }
    setState(next);
    startStats();
    stats.recordHint({ source: "earned", gameId: "wortcode", revealedCount: next.revealedIndices?.length });
    captureEvent(posthog, "hint_used", { gameId: "wortcode", dateKey, source: "earned" });
    setMessage("Hinweis: Buchstabe aufgedeckt.");
  }

  function startStats() {
    if (!dailyScope) recordEasyRoundStart("wortcode", puzzle.id);
    trackGameStarted(puzzle.id, puzzle.difficulty);
    stats.start({ gameId: "wortcode", playDate: dateKey, roundScope, puzzleId: puzzle.id, gameVersion: puzzle.version, wordLength: puzzle.wordLength, difficulty: puzzle.difficulty });
  }

  function submit() {
    if (!progressLoaded) return;
    startStats();
    const result = submitWortcodeGuess(puzzle, state, inputLetters.join(""), { ignoreAttemptLimit: continuedAfterLoss });

    setState(result.state);
    setMessage(result.ok ? result.state.status === "won" ? "Code geknackt!" : result.state.status === "lost" ? "Heute nicht geknackt." : "" : rejectMessage(result.reason));
    if (result.ok) {
      const lastGuess = result.state.guesses[result.state.guesses.length - 1];

      stats.recordAcceptedGuess(lastGuess.value, { exactMatches: lastGuess.exactMatches, misplacedMatches: lastGuess.misplacedMatches });
      setInputLetters(createEmptyInput(puzzle.wordLength));
      setCursorIndex(0);
    } else {
      stats.recordRejectedGuess(result.reason, inputLetters.join(""));
      setShakeTick((value) => value + 1);
    }
    if (result.ok && result.state.status === "lost") {
      stats.finish("lost");
      setFinishedAt(Date.now());
      setLossVisible(true);
      captureEvent(posthog, "game_completed", { gameId: "wortcode", dateKey, durationMs: elapsedSeconds * 1000, attempts: result.state.guesses.length, outcome: "lost", success: false });
    } else if (result.ok && isFinishedGameStatus(result.state.status)) {
      if (continuedAfterLoss && result.state.status === "won") stats.finishAfterLoss("solved");
      else stats.finish(result.state.status, result.state.status === "won" ? personalBest.check : undefined);
      if (result.state.status === "won") {
        if (continuedAfterLoss) captureEvent(posthog, "game_solved_after_loss", { gameId: "wortcode", dateKey, attempts: result.state.guesses.length });
      }
      setFinishedAt(Date.now());
      setResultVisible(true);
      captureEvent(posthog, "game_completed", {
        gameId: "wortcode",
        dateKey,
        durationMs: elapsedSeconds * 1000,
        attempts: result.state.guesses.length,
        outcome: result.state.status,
        success: result.state.status === "won" && !continuedAfterLoss,
      });
    }
  }

  function toggleMark(guessIndex: number, letterIndex: number) {
    setState((current) => toggleWortcodeLetterMark(current, guessIndex, letterIndex));
  }

  function reveal() {
    if (!progressLoaded) return;
    startStats();
    if (continuedAfterLoss) stats.finishAfterLoss("revealed");
    else stats.finish("revealed");
    captureEvent(posthog, "solution_revealed", { gameId: "wortcode", dateKey, attempts: state.guesses.length });
    captureEvent(posthog, "game_completed", {
      gameId: "wortcode",
      dateKey,
      durationMs: elapsedSeconds * 1000,
      attempts: state.guesses.length,
      outcome: "revealed",
      success: false,
    });
    setState((current) => revealWortcodeSolution(current));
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
    captureEvent(posthog, "game_continued_after_loss", { gameId: "wortcode", dateKey, attempts: state.guesses.length });
  }

  async function startNextWord() {
    if (dailyScope) {
      router.replace((dailyScope === "daily_archive" ? "/tageskniffe-archiv" : "/") as never);
      return;
    }
    const nextGame = createNextWortcodeGame(puzzle.answer, today, bucketPreset, packs, await useEasyRound("wortcode"));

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
  }

  function resultTitle() {
    if (state.status === "won") return "Code geknackt.";
    if (state.status === "lost") return "Heute nicht geknackt.";

    return "Aufgelöst.";
  }

  function goBack() {
    if (state.status === "playing" && state.guesses.length > 0) {
      captureEvent(posthog, "game_abandoned", { gameId: "wortcode", dateKey, attempts: state.guesses.length });
    }
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  const hintDisabled = state.status !== "playing" || (hintPolicy !== "ads" && !hintWallet.canConsume);
  const hintLabel = hintPolicy === "ads" ? "💡 Hinweis (Werbung)" : `💡 Hinweis (${hintWallet.wallet.balance}/3)`;

  return (
    <GameScreenFrame
      onContentLayout={board.onContentLayout}
      actions={
        <View style={{ flexDirection: "row", flexShrink: 1, flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "center" }}>
          {state.status === "playing" ? <SmallGameAction disabled={hintDisabled} label={hintLabel} onPress={useHint} /> : null}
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
        captureEvent(posthog, "help_opened", { gameId: "wortcode", dateKey, source: "manual" });
        help.open();
      }}
       progressLabel={continuedAfterLoss ? `${state.guesses.length} Versuche · frei` : `${state.guesses.length}/${puzzle.maxAttempts} Versuche`}
      subtitle={`${puzzle.wordLength} Buchstaben`}
      title="Wortcode"
    >
      <View style={styles.wrap}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <GrowingGuessBoard maxRows={puzzle.maxAttempts} rowGap={ROW_GAP} rowMinHeight={board.minHeight} style={styles.history}>
            {state.guesses.map((guess, guessIndex) => {
              const absent = puzzle.wordLength - guess.exactMatches - guess.misplacedMatches;

              return (
                <Animated.View
                  accessibilityLabel={`${guess.value}. ${guess.exactMatches} exakt, ${guess.misplacedMatches} enthalten, ${absent} falsch.`}
                  entering={FadeInDown.duration(tokens.motion.quick)}
                  key={guess.value}
                  layout={LinearTransition.springify().damping(16)}
                  style={styles.guessRow}
                >
                  <View style={[styles.letterRow, { gap: tileLayout.gap, flex: 1 }]}>
                    {Array.from(guess.value).map((letter, letterIndex) => {
                      const mark = effectiveMarks[guessIndex]?.[letterIndex] ?? "none";

                      return (
                        <Pressable
                          accessibilityLabel={`${letter.toUpperCase()}, ${markLabel(mark)}`}
                          accessibilityRole="button"
                          key={`${guess.value}-${letterIndex}`}
                          onPress={() => toggleMark(guessIndex, letterIndex)}
                          style={[styles.letterTile, { minHeight: board.minHeight }, mark === "included" && styles.includedTile, mark === "exact" && styles.exactTile, mark === "excluded" && styles.excludedTile]}
                        >
                          <Text style={[styles.letterText, { fontSize: board.fontSize, minWidth: 12, textAlign: "center" }, (mark === "exact" || mark === "excluded") && styles.markedLetterText]}>{letter.toUpperCase()}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <View style={styles.feedbackBoxes}>
                    <View style={[styles.feedbackBox, styles.feedbackBoxGreen]}>
                      <Text style={styles.feedbackBoxText}>{guess.exactMatches}</Text>
                    </View>
                    <View style={[styles.feedbackBox, styles.feedbackBoxYellow]}>
                      <Text style={styles.feedbackBoxText}>{guess.misplacedMatches}</Text>
                    </View>
                    <View style={[styles.feedbackBox, styles.feedbackBoxRed]}>
                      <Text style={styles.feedbackBoxText}>{absent}</Text>
                    </View>
                  </View>
                </Animated.View>
              );
            })}
            {state.status === "playing" ? (
              <ShakeView trigger={shakeTick}>
                <Animated.View
                  entering={FadeInDown.duration(tokens.motion.quick)}
                  layout={LinearTransition.springify().damping(16)}
                  style={styles.inputRow}
                >
                  <View style={[styles.letterRow, { gap: tileLayout.gap }]}>
                    {inputLetters.map((letter, letterIndex) => {
                      const placeholder = !letter ? revealedLetters[letterIndex] : null;
                      return (
                        <Pressable
                          accessibilityLabel={`Buchstabe ${letterIndex + 1}${letter ? `: ${letter.toUpperCase()}` : placeholder ? `, Hinweis ${placeholder.toUpperCase()}` : " leer"}`}
                          accessibilityRole="button"
                          key={`input-${letterIndex}`}
                          onPress={() => setCursorIndex(letterIndex)}
                          style={[
                            styles.letterTile,
                            { minHeight: board.minHeight },
                            letterIndex === cursorIndex && styles.activeTile,
                          ]}
                        >
                          <Text style={[styles.letterText, { fontSize: board.fontSize, minWidth: 12, textAlign: "center" }, placeholder && styles.placeholderText]}>{(letter || placeholder || "").toUpperCase()}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </Animated.View>
              </ShakeView>
            ) : null}
          </GrowingGuessBoard>

        </ScrollView>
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
        gameId="wortcode"
        guesses={state.guesses.map((guess) => guess.value)}
        message={continuedAfterLoss && state.status === "won" ? "Nachträglich gelöst." : state.status === "won" ? "Wort gefunden." : "Die Lösung wird angezeigt."}
        onFeedback={(rating) => captureEvent(posthog, "game_feedback_submitted", { gameId: "wortcode", dateKey, rating, outcome: state.status })}
        onHome={() => router.replace("/")}
        actionLabel={nextDailyKniffRoute ? "Nächster Tageskniff" : undefined}
        onNext={() => {
          setResultVisible(false);

          if (nextDailyKniffRoute) setTimeout(() => router.replace(nextDailyKniffRoute as never), 0);
          else startNextWord();
        }}
        onShare={() => captureEvent(posthog, "result_shared", { gameId: "wortcode", dateKey, scope: "game", outcome: state.status })}
        onViewed={() => captureEvent(posthog, "result_viewed", { gameId: "wortcode", dateKey, scope: "game", outcome: state.status, success: state.status === "won" })}
        outcome={state.status === "playing" ? undefined : state.status}
        shareText={buildSimpleShareText("Wortcode", dateKey, state.status, `${state.guesses.length} Versuche · ${elapsedSeconds} Sek.`)}
        solution={puzzle.answer}
        success={state.status === "won" && !continuedAfterLoss}
        stats={[
          { label: "Versuche", value: state.guesses.length },
          { label: "Zeit", value: `${elapsedSeconds} Sek.` },
        ]}
        title={continuedAfterLoss && state.status === "won" ? "Nachträglich gelöst." : resultTitle()}
        visible={resultVisible && state.status !== "playing"}
      />
      <HelpModal {...gameHelp.wortcode} onClose={help.close} visible={help.visible} />
    </GameScreenFrame>
  );
}

function markLabel(mark: WortcodeLetterMark): string {
  if (mark === "included") return "als enthalten markiert";
  if (mark === "exact") return "als exakt markiert";
  if (mark === "excluded") return "als falsch markiert";

  return "nicht markiert";
}

function getLetterStates(marks: WortcodeLetterMark[][], state: WortcodeState): Record<string, KeyboardLetterState> {
  const letterStates: Record<string, KeyboardLetterState> = {};

  state.guesses.forEach((guess, guessIndex) => {
    Array.from(guess.value).forEach((letter, letterIndex) => {
      if (marks[guessIndex]?.[letterIndex] === "excluded") letterStates[letter] = "absent";
    });
  });

  return letterStates;
}

const styles = StyleSheet.create({
  wrap: { flex: 1, gap: tokens.space.sm },
  scrollContent: { flexGrow: 1, gap: tokens.space.md, paddingBottom: tokens.space.md },
  history: { flex: 1 },
  guessRow: { flexDirection: "row", alignItems: "center", gap: tokens.space.sm },
  inputRow: { gap: tokens.space.sm },
  letterRow: { flexDirection: "row" },
  letterTile: { flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center", borderRadius: tokens.radius.sm, backgroundColor: tokens.surface.control, borderWidth: 2, borderColor: tokens.color.line },
  activeTile: { borderColor: tokens.color.primary, backgroundColor: tokens.color.primaryLight },
  includedTile: { backgroundColor: tokens.semantic.partial, borderColor: tokens.semantic.partial },
  exactTile: { backgroundColor: tokens.semantic.correct, borderColor: tokens.semantic.correct },
  excludedTile: { backgroundColor: tokens.semantic.wrong, borderColor: tokens.semantic.wrong },
  letterText: { color: tokens.color.ink, fontSize: 18, ...tokens.typography.gameLetter },
  placeholderText: { color: tokens.color.muted, opacity: 0.45 },
  markedLetterText: { color: "white" },
  feedbackBoxes: { flexDirection: "row", gap: 4, marginLeft: tokens.space.xs },
  feedbackBox: { width: 28, height: 28, alignItems: "center", justifyContent: "center", borderRadius: 6, borderWidth: 1 },
  feedbackBoxGreen: { backgroundColor: tokens.semantic.correct, borderColor: tokens.semantic.correct },
  feedbackBoxYellow: { backgroundColor: tokens.semantic.partial, borderColor: tokens.semantic.partial },
  feedbackBoxRed: { backgroundColor: tokens.semantic.wrong, borderColor: tokens.semantic.wrong },
  feedbackBoxText: { color: "white", fontSize: 13, fontWeight: "900" },
  answer: { color: tokens.color.ink, fontSize: tokens.type.h2, fontWeight: "900", textAlign: "center" }
});
