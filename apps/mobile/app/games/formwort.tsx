import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { usePostHog } from "posthog-react-native";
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
import { getBerlinDateKey } from "@/daily/date";
import { useNextOpenDailyKniff } from "@/dailyKniffe/continuation";
import { tokens } from "@/design/tokens";
import { createNextFormwortGame, createScheduledFormwortGame, restoreFormwortPuzzle } from "@/games/formwort/daily";
import { useEasyRound } from "@/onboarding/easyRounds";
import { getScheduledDailyPuzzle } from "@/dailyKniffe/schedule";
import {
  applyFormwortHint,
  applyFormwortInputLetter,
  getFormwortLetterStates,
  getFormwortRevealedLetters,
  removeFormwortInputLetter,
  revealFormwortSolution,
  submitFormwortGuess,
} from "@/games/formwort/engine";
import type { FormwortState } from "@/games/formwort/types";
import { gameHelp } from "@/games/help";
import { useFirstGameHelp } from "@/games/useFirstGameHelp";
import { games } from "@/games/registry";
import { useFittedBoardMetrics } from "@/games/useFittedBoardMetrics";
import { getWordTileLayout } from "@/games/wordTileLayout";
import { BucketPreset } from "@/games/wordBuckets";
import { updateBadgeCount } from "@/notifications/badge";
import { scheduleDailyReminder } from "@/notifications/scheduler";
import { useActiveTimer } from "@/hooks/useActiveTimer";
import { getStoredOfficialOutcome, isRestorableRound, loadProgress, loadProgressForGames, mergeCompletedStatus, resolveOfficialOutcome, saveProgress, type StoredProgress } from "@/storage/progress";
import { getPreset, loadWordBucketSettings } from "@/storage/wordBuckets";
import { isFinishedGameStatus, useGameRecorder } from "@/stats/recorder";
import { usePersonalBest } from "@/stats/usePersonalBest";
import { usePacksSettings } from "@/hooks/usePacksSettings";
import { useHintWallet } from "@/hints/useHintWallet";
import { getHintPolicy, requestAdHint } from "@/hints/policy";
import { buildMarkedGridShareText } from "@/games/share/grid";
import { rejectMessage } from "@/games/rejectMessages";

type FormwortGame = ReturnType<typeof createNextFormwortGame>;

const ROW_GAP = 6;

const symbolColors = [
  tokens.semantic.brandAccent,
  tokens.gameAccent.between,
  tokens.semantic.correct,
  tokens.gameAccent.doppel,
  tokens.semantic.partial,
  tokens.gameAccent.wortleiter,
  tokens.gameAccent.formwort,
  tokens.gameAccent.wortschmelze,
];

function createEmptyInput(length: number) {
  return Array.from({ length }, () => "");
}

function symbolColor(symbol: string): string {
  return symbolColors[Math.abs(symbol.codePointAt(0) ?? 0) % symbolColors.length];
}

function tileStyle(minHeight: number, symbol: string, colorForSymbol: (s: string) => string, mark?: string, isActive?: boolean) {
  return [
    styles.tile,
    { minHeight },
    isActive && styles.activeTile,
    symbol && !isActive && { borderColor: colorForSymbol(symbol) },
    mark === "absent" && styles.absent,
    mark === "present" && styles.present,
    mark === "correct" && styles.correct,
  ];
}

export default function FormwortScreen() {
  const router = useRouter();
  const posthog = usePostHog();
  const today = getBerlinDateKey();
  const params = useLocalSearchParams<{ dateKey?: string; scope?: "daily" | "daily_archive" }>();
  const dailyScope = params.scope === "daily" || params.scope === "daily_archive" ? params.scope : null;
  const requestedDateKey = typeof params.dateKey === "string" ? params.dateKey : today;
  const scheduledPuzzle = dailyScope ? getScheduledDailyPuzzle("formwort", requestedDateKey) : null;
  const progressScope = dailyScope ? "daily" : "free";
  const roundScope = dailyScope ?? "free";
  const stats = useGameRecorder();
  const completedAtRef = useRef<string | undefined>(undefined);
  const completedStatusRef = useRef<StoredProgress["status"] | undefined>(undefined);
  const officialOutcomeRef = useRef<StoredProgress["officialOutcome"] | undefined>(undefined);
  const [bucketPreset, setBucketPreset] = useState<BucketPreset>("klassisch");
  const { packs } = usePacksSettings();
  const [game, setGame] = useState<FormwortGame>(() => scheduledPuzzle
    ? createScheduledFormwortGame(requestedDateKey, scheduledPuzzle)
    : createNextFormwortGame(undefined, today, "klassisch"));

  useEffect(() => {
    loadWordBucketSettings().then((s) => setBucketPreset(getPreset(s)));
  }, []);
  const { dateKey, puzzle } = game;
  const personalBest = usePersonalBest(puzzle.id);
  const trackGameStarted = useGameStarted(posthog, "formwort", dateKey);
  const [state, setState] = useState<FormwortState>(game.state);
  useGameAnalyticsProgress("formwort", state.guesses.length);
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
  const nextDailyKniffRoute = useNextOpenDailyKniff("formwort", dateKey, dailyScope === "daily" && state.status === "won" && officialOutcomeRef.current !== "lost");
  const hintWallet = useHintWallet();
  const hintPolicy = getHintPolicy();
  const revealedLetters = getFormwortRevealedLetters(puzzle, state);
  const help = useFirstGameHelp({
    enabled: progressLoaded && state.status === "playing",
    gameId: "formwort",
    onAutomaticOpen: () => captureEvent(posthog, "help_opened", { gameId: "formwort", dateKey, source: "automatic" }),
  });

  useEffect(() => {
    captureEvent(posthog, "screen_viewed", { screen: "formwort", params: { dateKey } });
  }, [dateKey, posthog]);

  useEffect(() => {
    Promise.all([loadProgress<FormwortState>("formwort", requestedDateKey, progressScope), dailyScope ? Promise.resolve(false) : useEasyRound()]).then(([progress, easy]) => {
      completedAtRef.current = progress?.completedAt;
      completedStatusRef.current = progress?.completedStatus;
      officialOutcomeRef.current = undefined;
      setContinuedAfterLoss(false);
      const restoredPuzzle = dailyScope && scheduledPuzzle
        ? createScheduledFormwortGame(requestedDateKey, scheduledPuzzle).puzzle
        : restoreFormwortPuzzle(progress?.puzzle);
      if (restoredPuzzle && isRestorableRound(progress, restoredPuzzle.id)) {
        officialOutcomeRef.current = getStoredOfficialOutcome(progress);
        setContinuedAfterLoss(Boolean(progress.continuedAfterLoss && !progress.postLossCompletion));
        const nextGame = { dateKey: progress.dateKey, puzzle: restoredPuzzle, state: progress.state };
        setGame(nextGame);
        setState(progress.state);
        setInputLetters(createEmptyInput(nextGame.puzzle.wordLength));
        setCursorIndex(0);
      } else if (!dailyScope && easy) {
        const nextGame = createNextFormwortGame(undefined, today, "klassisch", undefined, true);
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
    saveProgress({ gameId: "formwort", dateKey, scope: progressScope, completedStatus, puzzle, puzzleId: puzzle.id, puzzleVersion: puzzle.version, status: state.status, state, completedAt, officialOutcome, continuedAfterLoss, officialLossAttemptCount: continuedAfterLoss ? puzzle.maxAttempts : undefined, solvedAfterLoss: continuedAfterLoss && state.status === "won", postLossCompletion: continuedAfterLoss && state.status === "won" ? "solved" : continuedAfterLoss && state.status === "revealed" ? "revealed" : undefined }).then(() => {
      if (dailyScope === "daily" && state.status !== "playing") scheduleDailyReminder().catch(() => {});
    });
  }, [continuedAfterLoss, dateKey, progressLoaded, puzzle, state]);

  useEffect(() => {
    if (state.status !== "playing" && dailyScope !== "daily_archive") loadProgressForGames(games.map((g) => g.id), dateKey, progressScope).then((progress) => {
      updateBadgeCount(progress);
    });
  }, [state.status, dateKey]);

  const canSubmit = inputLetters.every(Boolean) && state.status === "playing";
  const letterStates = getFormwortLetterStates(state);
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
  const visibleRows = state.guesses.length + (state.status === "playing" ? 1 : 0);

  function addLetter(letter: string) {
    if (!progressLoaded || state.status !== "playing") return;
    startStats();
    setInputLetters((current) => {
      const next = applyFormwortInputLetter(puzzle.symbols, current, cursorIndex, letter);
      setCursorIndex(next.cursorIndex);
      return next.letters as string[];
    });
  }

  function backspace() {
    setInputLetters((current) => {
      const next = removeFormwortInputLetter(puzzle.symbols, current, cursorIndex);
      setCursorIndex(next.cursorIndex);
      return next.letters as string[];
    });
  }

  async function useHint() {
    if (state.status !== "playing") return;
    if (hintPolicy === "ads") {
      const ok = await requestAdHint();
      if (!ok) {
        captureEvent(posthog, "hint_unavailable", { gameId: "formwort", dateKey, reason: "ad_unavailable" });
        setMessage("Werbung gerade nicht verfügbar.");
        return;
      }
      const next = applyFormwortHint(puzzle, state);
      if (next === state) { setMessage("Alle Buchstaben schon aufgedeckt."); return; }
      setState(next);
      startStats();
      stats.recordHint({ source: "ad", gameId: "formwort" });
      captureEvent(posthog, "hint_used", { gameId: "formwort", dateKey, source: "ad" });
      setMessage("Buchstabe aufgedeckt.");
      return;
    }
    if (!hintWallet.canConsume) {
      setMessage(`Keine Hinweise. Nächster Hinweis in ${Math.max(1, Math.ceil((hintWallet.nextHintInMs ?? 0) / 60_000))} Min.`);
      return;
    }
    const next = applyFormwortHint(puzzle, state);
    if (next === state) { setMessage("Alle Buchstaben schon aufgedeckt."); return; }
    const consumed = await hintWallet.tryConsume();
    if (!consumed) { setMessage("Keine Hinweise verfügbar."); return; }
    setState(next);
    startStats();
    stats.recordHint({ source: "earned", gameId: "formwort", revealedCount: next.revealedIndices?.length });
    captureEvent(posthog, "hint_used", { gameId: "formwort", dateKey, source: "earned" });
    setMessage("Hinweis: Buchstabe aufgedeckt.");
  }

  function startStats() {
    trackGameStarted(puzzle.id);
    stats.start({ gameId: "formwort", playDate: dateKey, roundScope, puzzleId: puzzle.id, gameVersion: puzzle.version, wordLength: puzzle.wordLength });
  }

  function submit() {
    startStats();
    const result = submitFormwortGuess(puzzle, state, inputLetters.join(""), { ignoreAttemptLimit: continuedAfterLoss });

    setState(result.state);
    setMessage(result.ok ? result.state.status === "won" ? "Form geknackt!" : result.state.status === "lost" ? "Heute nicht geknackt." : "" : rejectMessage(result.reason));
    if (result.ok) {
      stats.recordAcceptedGuess(result.guess.value, { marks: [...result.guess.marks] });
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
      captureEvent(posthog, "game_completed", { gameId: "formwort", dateKey, durationMs: elapsedSeconds * 1000, attempts: result.state.guesses.length, outcome: "lost", success: false });
    } else if (result.ok && isFinishedGameStatus(result.state.status)) {
      if (continuedAfterLoss && result.state.status === "won") stats.finishAfterLoss("solved"); else stats.finish(result.state.status, result.state.status === "won" ? personalBest.check : undefined);
      if (result.state.status === "won") {
        if (continuedAfterLoss) captureEvent(posthog, "game_solved_after_loss", { gameId: "formwort", dateKey, attempts: result.state.guesses.length });
      }
      setFinishedAt(Date.now());
      setResultVisible(true);
      captureEvent(posthog, "game_completed", { gameId: "formwort", dateKey, durationMs: elapsedSeconds * 1000, attempts: result.state.guesses.length, outcome: result.state.status, success: result.state.status === "won" && !continuedAfterLoss });
    }
  }

  function reveal() {
    startStats();
    if (continuedAfterLoss) stats.finishAfterLoss("revealed"); else stats.finish("revealed");
    captureEvent(posthog, "solution_revealed", { gameId: "formwort", dateKey, attempts: state.guesses.length });
    captureEvent(posthog, "game_completed", { gameId: "formwort", dateKey, durationMs: elapsedSeconds * 1000, attempts: state.guesses.length, outcome: "revealed", success: false });
    setState((current) => revealFormwortSolution(current));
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
    captureEvent(posthog, "game_continued_after_loss", { gameId: "formwort", dateKey, attempts: state.guesses.length });
  }

  async function startNextWord() {
    if (dailyScope) {
      router.replace((dailyScope === "daily_archive" ? "/tageskniffe-archiv" : "/") as never);
      return;
    }
    const nextGame = createNextFormwortGame(puzzle.answer, today, bucketPreset, packs, await useEasyRound());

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
    if (state.status === "won") return "Form geknackt.";
    if (state.status === "lost") return "Heute nicht geknackt.";

    return "Aufgelöst.";
  }

  function goBack() {
    if (state.status === "playing" && state.guesses.length > 0) {
      captureEvent(posthog, "game_abandoned", { gameId: "formwort", dateKey, attempts: state.guesses.length });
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
        captureEvent(posthog, "help_opened", { gameId: "formwort", dateKey, source: "manual" });
        help.open();
      }}
       progressLabel={continuedAfterLoss ? `${state.guesses.length} Versuche · frei` : `${state.guesses.length}/${puzzle.maxAttempts} Versuche`}
      subtitle={`${puzzle.wordLength} Buchstaben`}
      title="Formwort"
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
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
                    const symbol = inputRow && !letter ? puzzle.symbols[letterIndex] : "";
                    const isActive = inputRow && !guess && letterIndex === cursorIndex && state.status === "playing";

                    return (
                      <Pressable
                        disabled={Boolean(guess)}
                        key={`${rowIndex}-${letterIndex}`}
                        onPress={() => {
                          if (inputRow) setCursorIndex(letterIndex);
                        }}
                        style={tileStyle(boardTileMinHeight, symbol, symbolColor, mark, isActive)}
                      >
                        <Text
                          style={[
                            styles.tileText,
                            { fontSize: boardTileTextSize, minWidth: 12, textAlign: "center" },
                            symbol && !placeholder && styles.symbolText,
                            symbol && !placeholder && { color: symbolColor(symbol), fontSize: tileLayout.symbolFontSize },
                            placeholder && styles.placeholderText,
                            mark && styles.markedTileText,
                          ]}
                        >
                          {(letter || placeholder || symbol).toLocaleUpperCase("de-DE")}
                        </Text>
                      </Pressable>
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
      </ScrollView>
      <ConfirmModal confirmLabel="Lösung zeigen" message="Die Runde wird beendet und zählt nicht als gewonnen." onCancel={() => setGiveUpVisible(false)} onConfirm={reveal} title="Lösung anzeigen?" visible={giveUpVisible} />
      <ContinueAfterLossModal onContinue={continueAfterLoss} onGiveUp={reveal} showGiveUp={!dailyScope} visible={lossVisible} />
      <GameResultModal
        personalBest={personalBest.best}
        attempts={state.guesses.length}
        dateKey={dateKey}
        durationMs={elapsedSeconds * 1000}
        gameId="formwort"
        guesses={state.guesses.map((guess) => guess.value)}
        message={state.status === "won" ? "Wort gefunden." : "Die Lösung wird angezeigt."}
        onFeedback={(rating) => captureEvent(posthog, "game_feedback_submitted", { gameId: "formwort", dateKey, rating, outcome: state.status })}
        onHome={() => router.replace("/")}
        actionLabel={nextDailyKniffRoute ? "Nächster Tageskniff" : undefined}
        onNext={() => {
          setResultVisible(false);

          if (nextDailyKniffRoute) setTimeout(() => router.replace(nextDailyKniffRoute as never), 0);
          else startNextWord();
        }}
        onShare={() => captureEvent(posthog, "result_shared", { gameId: "formwort", dateKey, scope: "game", outcome: state.status })}
        onViewed={() => captureEvent(posthog, "result_viewed", { gameId: "formwort", dateKey, scope: "game", outcome: state.status, success: state.status === "won" })}
        outcome={state.status === "playing" ? undefined : state.status}
        shareRows={state.guesses.map((guess) => ({ guess: guess.value, marks: guess.marks }))}
        shareText={buildMarkedGridShareText("Formwort", dateKey, state.status, state.guesses.map((guess) => ({ guess: guess.value, marks: guess.marks })), puzzle.answer)}
        solution={puzzle.answer}
        success={state.status === "won"}
        stats={[
          { label: "Versuche", value: state.guesses.length },
          { label: "Zeit", value: `${elapsedSeconds} Sek.` },
        ]}
        title={resultTitle()}
        visible={resultVisible && state.status !== "playing"}
      />
      <HelpModal {...gameHelp.formwort} onClose={help.close} visible={help.visible} />
    </GameScreenFrame>
  );
}

const styles = StyleSheet.create({
  scrollContent: { flexGrow: 1, paddingBottom: tokens.space.md },
  wrap: { gap: tokens.space.sm },
  tileRow: { flexDirection: "row" },
  tile: { flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: tokens.color.line, borderRadius: tokens.radius.sm, backgroundColor: tokens.surface.control },
  activeTile: { borderColor: tokens.color.primary, backgroundColor: tokens.color.primaryLight },
  tileText: { color: tokens.color.ink, fontSize: 25, ...tokens.typography.gameLetter },
  symbolText: { color: tokens.color.primaryDark, fontSize: 24 },
  placeholderText: { color: tokens.color.muted, opacity: 0.45 },
  markedTileText: { color: "white" },
  absent: { backgroundColor: tokens.semantic.eliminated, borderColor: tokens.semantic.eliminated },
  present: { backgroundColor: tokens.semantic.partial, borderColor: tokens.semantic.partial },
  correct: { backgroundColor: tokens.semantic.correct, borderColor: tokens.semantic.correct },
  answer: { color: tokens.color.ink, fontSize: tokens.type.h2, fontWeight: "900", textAlign: "center" },
});
