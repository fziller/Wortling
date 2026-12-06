import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { usePostHog } from "posthog-react-native";
import Animated, {
  FadeInDown,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming
} from "react-native-reanimated";

import { ConfirmModal } from "@/components/ConfirmModal";
import { captureEvent } from "@/analytics/events";
import { useGameStarted } from "@/analytics/useGameStarted";
import { useGameAnalyticsProgress } from "@/analytics/useGameAnalyticsProgress";
import { getBerlinDateKey } from "@/daily/date";
import { useNextOpenDailyKniff } from "@/dailyKniffe/continuation";
import { hashSeed } from "@/daily/seed";
import { GameScreenFrame } from "@/components/GameScreenFrame";
import { GameResultModal } from "@/components/GameResultModal";
import { HelpModal } from "@/components/HelpModal";
import { SmallGameAction } from "@/components/SmallGameAction";
import { tokens } from "@/design/tokens";
import { gameHelp } from "@/games/help";
import { useFirstGameHelp } from "@/games/useFirstGameHelp";
import { games } from "@/games/registry";
import { CONTENT_VERSION, WORD_LENGTH } from "@/games/between/content";
import { createNextBetweenGame } from "@/games/between/daily";
import { applyBetweenHint, getBetweenRevealedHintLetters, getOpenAlphabetLetters, getTargetRangeMetrics, revealSolution, submitGuess } from "@/games/between/engine";
import { displayWord } from "@/games/between/format";
import { BETWEEN_METRICS_VERSION, getBetweenGuessMetrics, getBetweenIntervalSnapshot, getBetweenRejectMetrics } from "@/games/between/stats";
import { BetweenState, Guess } from "@/games/between/types";
import { getWordTileLayout } from "@/games/wordTileLayout";
import { useActiveTimer } from "@/hooks/useActiveTimer";
import { updateBadgeCount } from "@/notifications/badge";
import { scheduleDailyReminder } from "@/notifications/scheduler";
import { BucketPreset } from "@/games/wordBuckets";
import { getPreset, loadWordBucketSettings } from "@/storage/wordBuckets";
import { isStartedProgress, loadProgress, loadProgressForGames, mergeCompletedStatus, saveProgress, type StoredProgress } from "@/storage/progress";
import { useGameRecorder } from "@/stats/recorder";
import { usePersonalBest } from "@/stats/usePersonalBest";
import { usePacksSettings } from "@/hooks/usePacksSettings";
import { buildSimpleShareText } from "@/games/share/grid";
import { getHintPolicy, requestAdHint } from "@/hints/policy";
import { useHintWallet } from "@/hints/useHintWallet";

const BOARD_LINE_HEIGHT = 132;
const DOT_SIZE = 20;
const DOT_MARGIN = 4;
const puzzleVersion = hashSeed(CONTENT_VERSION);
const TILE_FLIP_DELAY_MS = 45;
const TILE_FLIP_DURATION_MS = 260;
const wordCountFormatter = new Intl.NumberFormat("de-DE");
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const AnimatedText = Animated.createAnimatedComponent(Text);

function createEmptyInput(length: number) {
  return Array.from({ length }, () => "");
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function formatElapsedTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;

  return minutes > 0 ? `${minutes}:${String(rest).padStart(2, "0")}` : `${rest} Sek.`;
}

function formatWordCount(value: number): string {
  return wordCountFormatter.format(value);
}

export default function BetweenScreen() {
  const router = useRouter();
  const posthog = usePostHog();
  const today = getBerlinDateKey();
  const stats = useGameRecorder();
  const hintWallet = useHintWallet();
  const hintPolicy = getHintPolicy();
  const completedAtRef = useRef<string | undefined>(undefined);
  const completedStatusRef = useRef<StoredProgress["status"] | undefined>(undefined);
  const [bucketPreset, setBucketPreset] = useState<BucketPreset>("klassisch");
  const { packs } = usePacksSettings();
  const [state, setState] = useState<BetweenState>(() => createNextBetweenGame(undefined, today, "klassisch").state);
  useGameAnalyticsProgress("between", state.guesses.length);

  useEffect(() => {
    loadWordBucketSettings().then((s) => setBucketPreset(getPreset(s)));
  }, []);
  const [dateKey, setDateKey] = useState(today);
  const [inputLetters, setInputLetters] = useState(() => createEmptyInput(5));
  const [cursorIndex, setCursorIndex] = useState(0);
  const [modal, setModal] = useState<"reveal" | null>(null);
  const [resultVisible, setResultVisible] = useState(false);
  const [clearingDirection, setClearingDirection] = useState<Guess["direction"] | undefined>(undefined);
  const [progressLoaded, setProgressLoaded] = useState(false);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const { elapsedSeconds, reset: resetTimer } = useActiveTimer(state.status === "playing", finishedAt);
  const nextDailyKniffRoute = useNextOpenDailyKniff("between", dateKey, state.status === "won");
  const clearMovingGuessTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shake = useSharedValue(0);
  const winGlow = useSharedValue(0);
  const markerOpacity = useSharedValue(1);
  const markerY = useSharedValue(BOARD_LINE_HEIGHT / 2);
  const markerNudge = useSharedValue(0);

  const lastGuess = state.guesses[state.guesses.length - 1] as Guess | undefined;
  const rangeMetrics = getTargetRangeMetrics(state);
  const centerWord = state.status === "revealed" || state.status === "won" ? state.targetWord : undefined;
  const showScaleHints = Boolean(lastGuess);
  const puzzleId = `between-${state.targetWord}`;
  const personalBest = usePersonalBest(puzzleId);
  const trackGameStarted = useGameStarted(posthog, "between", dateKey);
  const hintPlaceholders = getBetweenRevealedHintLetters(state);
  const help = useFirstGameHelp({
    enabled: progressLoaded && state.status === "playing",
    gameId: "between",
    onAutomaticOpen: () => captureEvent(posthog, "help_opened", { gameId: "between", dateKey, source: "automatic" }),
  });
  const hintDisabled = state.status !== "playing" || (state.revealedHintIndices?.length ?? 0) >= Array.from(state.targetWord).length || (hintPolicy !== "ads" && !hintWallet.canConsume);
  const hintLabel = hintPolicy === "ads" ? "💡 Hinweis (Werbung)" : `💡 Hinweis (${hintWallet.wallet.balance}/3)`;

  function startStats() {
    trackGameStarted(puzzleId);
    stats.start({ gameId: "between", playDate: dateKey, puzzleId, gameVersion: puzzleVersion, wordLength: WORD_LENGTH });
  }

  useEffect(() => {
    captureEvent(posthog, "screen_viewed", { screen: "between", params: { dateKey } });
  }, [dateKey, posthog]);

  useEffect(() => {
    loadProgress<BetweenState>("between", today).then((progress) => {
      completedAtRef.current = progress?.completedAt;
      completedStatusRef.current = progress?.completedStatus;
      if (isStartedProgress(progress)) {
        setState(progress.state);
        setDateKey(progress.dateKey);
        setInputLetters(createEmptyInput(5));
        setFinishedAt(progress.completedAt ? Date.parse(progress.completedAt) : null);
        setResultVisible(progress.status !== "playing");
      }
      setProgressLoaded(true);
    });
  }, [today]);

  useEffect(() => {
    if (!progressLoaded) return;

    const completedAt = state.status !== "playing" ? new Date().toISOString() : completedAtRef.current;
    const status = state.status === "abandoned" ? "revealed" : state.status;
    const completedStatus = mergeCompletedStatus(completedStatusRef.current, state.status !== "playing" ? status : undefined);
    completedAtRef.current = completedAt;
    completedStatusRef.current = completedStatus;
    saveProgress({
      gameId: "between",
      dateKey,
      puzzle: { targetWord: state.targetWord },
      puzzleId,
      puzzleVersion,
      completedStatus,
      status,
      state,
      completedAt,
    });
  }, [dateKey, progressLoaded, puzzleId, state]);

  useEffect(() => {
    if (state.status !== "playing") {
      loadProgressForGames(games.map((game) => game.id), dateKey).then((progress) => {
        updateBadgeCount(progress, dateKey);
        scheduleDailyReminder().catch(() => {});
      });
    }
  }, [state.status, dateKey]);

  useEffect(() => {
    const rawY = (rangeMetrics.targetPositionPercent / 100) * BOARD_LINE_HEIGHT;
    const nextY = clamp(rawY, DOT_MARGIN, BOARD_LINE_HEIGHT - DOT_SIZE - DOT_MARGIN);
    const nudge = lastGuess?.direction === "before" ? -10 : lastGuess?.direction === "after" ? 10 : 0;

    markerOpacity.value = withTiming(1, { duration: tokens.motion.quick });
    markerY.value = withSpring(nextY, { damping: 15, stiffness: 120 });
    markerNudge.value = withSequence(
      withTiming(nudge, { duration: tokens.motion.normal }),
      withSpring(0, { damping: 9, stiffness: 80 })
    );
  }, [lastGuess, markerNudge, markerOpacity, markerY, rangeMetrics.targetPositionPercent]);

  useEffect(() => {
    if (state.status === "won") {
      setFinishedAt((current) => current ?? Date.now());
      setResultVisible(true);
      winGlow.value = withSequence(
        withTiming(1, { duration: tokens.motion.normal }),
        withSpring(0.35, { damping: 8, stiffness: 90 })
      );
    }
  }, [state.status, winGlow]);

  useEffect(() => {
    return () => {
      if (clearMovingGuessTimeout.current) {
        clearTimeout(clearMovingGuessTimeout.current);
      }
    };
  }, []);

  const shakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shake.value }]
  }));

  const glowStyle = useAnimatedStyle(() => ({
    shadowOpacity: 0.12 + winGlow.value * 0.28,
    transform: [{ scale: 1 + winGlow.value * 0.025 }]
  }));

  const markerStyle = useAnimatedStyle(() => ({
    opacity: markerOpacity.value,
    transform: [{ translateY: markerY.value + markerNudge.value }]
  }));

  function fail() {
    shake.value = withSequence(
      withTiming(-10, { duration: 45 }),
      withTiming(10, { duration: 70 }),
      withTiming(-6, { duration: 55 }),
      withTiming(0, { duration: 55 })
    );
  }

  function guess() {
    startStats();
    const result = submitGuess(state, inputLetters.join(""));

    if (!result.ok) {
      fail();
      setClearingDirection(undefined);
      stats.recordRejectedGuess(result.reason, inputLetters.join(""), getBetweenRejectMetrics(state, result.code, inputLetters.join("")));
      return;
    }

    if (clearMovingGuessTimeout.current) {
      clearTimeout(clearMovingGuessTimeout.current);
    }

    setState(result.state);
    setCursorIndex(0);
    stats.recordAcceptedGuess(result.guess.word, getBetweenGuessMetrics(state, result.guess));

    if (result.state.status === "won") {
      stats.finish("won", personalBest.check);
      hintWallet.onWin().then((granted) => {
        if (granted) {
          // Preserve the result modal message; the wallet indicator updates after returning.
        }
      });
      captureEvent(posthog, "game_completed", {
        gameId: "between",
        dateKey,
        durationMs: elapsedSeconds * 1000,
        attempts: result.state.guesses.length,
        outcome: "won",
        success: true,
      });
    }

    if (result.guess.direction !== "hit") {
      setClearingDirection(result.guess.direction);
      clearMovingGuessTimeout.current = setTimeout(() => {
        setInputLetters(createEmptyInput(5));
        clearMovingGuessTimeout.current = setTimeout(() => setClearingDirection(undefined), TILE_FLIP_DURATION_MS + 5 * TILE_FLIP_DELAY_MS);
      }, tokens.motion.quick);
    } else {
      setInputLetters(createEmptyInput(5));
    }

  }

  function addLetter(letter: string) {
    if (!progressLoaded || state.status !== "playing") return;
    startStats();
    setInputLetters((current) => current.map((item, index) => index === cursorIndex ? letter : item));
    setCursorIndex((current) => Math.min(current + 1, 4));
  }

  function backspace() {
    setInputLetters((current) => {
      if (current[cursorIndex]) {
        return current.map((item, index) => index === cursorIndex ? "" : item);
      }

      const previousIndex = Math.max(cursorIndex - 1, 0);
      setCursorIndex(previousIndex);

      return current.map((item, index) => index === previousIndex ? "" : item);
    });
  }

  async function useHint() {
    const next = applyBetweenHint(state);
    if (next === state) {
      return;
    }

    let source = "earned";
    if (hintPolicy === "ads") {
      const ok = await requestAdHint();
      if (!ok) {
        captureEvent(posthog, "hint_unavailable", { gameId: "between", dateKey, reason: "ad_unavailable" });
        return;
      }
      source = "ad";
    } else {
      const consumed = await hintWallet.tryConsume();
      if (!consumed) return;
    }

    startStats();
    setState(next);
    const interval = getBetweenIntervalSnapshot(state);
    const revealedCount = next.revealedHintIndices?.length ?? 0;
    stats.recordHint({
      metricsVersion: BETWEEN_METRICS_VERSION,
      source,
      gameId: "between",
      kind: "letter",
      wordLength: WORD_LENGTH,
      revealedCount,
      remainingLetters: WORD_LENGTH - revealedCount,
      guessesSoFar: state.guesses.length,
      candidateWords: interval.candidateWords,
      intervalPercent: interval.intervalPercent,
    });
    captureEvent(posthog, "hint_used", { gameId: "between", dateKey, source });
  }

  function startNextWord() {
    const nextGame = createNextBetweenGame(state.targetWord, today, bucketPreset, packs);

    if (clearMovingGuessTimeout.current) {
      clearTimeout(clearMovingGuessTimeout.current);
    }

    setClearingDirection(undefined);
    setState(nextGame.state);
    setDateKey(nextGame.dateKey);
    setInputLetters(createEmptyInput(5));
    setCursorIndex(0);
    setModal(null);
    setResultVisible(false);
    resetTimer();
    setFinishedAt(null);
    markerOpacity.value = 1;
    markerY.value = BOARD_LINE_HEIGHT / 2;
    markerNudge.value = 0;
    winGlow.value = 0;
  }

  function revealRound() {
    startStats();
    stats.finish("revealed");
    captureEvent(posthog, "solution_revealed", { gameId: "between", dateKey, attempts: state.guesses.length });
    captureEvent(posthog, "game_completed", {
      gameId: "between",
      dateKey,
      durationMs: elapsedSeconds * 1000,
      attempts: state.guesses.length,
      outcome: "revealed",
      success: false,
    });
    setState(revealSolution(state));
    setModal(null);
    setFinishedAt(Date.now());
    setResultVisible(true);
  }

  function goBack() {
    if (state.status === "playing" && state.guesses.length > 0) {
      captureEvent(posthog, "game_abandoned", { gameId: "between", dateKey, attempts: state.guesses.length });
    }
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  return (
    <GameScreenFrame
      actions={state.status === "playing" ? (
        <View style={{ flexDirection: "row", flexShrink: 1, flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "center" }}>
          <SmallGameAction disabled={hintDisabled} label={hintLabel} onPress={useHint} />
          <SmallGameAction label="Lösung anzeigen" onPress={() => setModal("reveal")} variant="reveal" />
        </View>
      ) : null}
      keyboard={{
        disabled: state.status !== "playing",
        onBackspace: backspace,
        onLetter: addLetter,
        onSubmit: guess,
        submitDisabled: !inputLetters.every(Boolean) || state.status !== "playing",
      }}
      onBack={goBack}
      onHelp={() => {
        captureEvent(posthog, "help_opened", { gameId: "between", dateKey, source: "manual" });
        help.open();
      }}
      title="Dazwischen"
    >
      <View style={styles.keyboard}>
        <Animated.View entering={FadeInDown.delay(80)}>
          <Animated.View style={[styles.boardCard, glowStyle]}>
            <View style={styles.rangeStats}>
              <Text style={styles.statText}>{state.guesses.length} Versuche</Text>
            </View>

            <View style={styles.boardWrap}>
              <View style={styles.sideRail}>
                {showScaleHints ? (
                  <View style={[styles.distanceBubble, styles.distanceBubbleTop]}>
                    <Text style={styles.distanceText}>{formatWordCount(rangeMetrics.topDistanceWords)}</Text>
                  </View>
                ) : null}
                <View style={styles.boardLine}>
                  {showScaleHints ? <Animated.View style={[styles.orangeDot, markerStyle]} /> : null}
                </View>
                {showScaleHints ? (
                  <View style={[styles.distanceBubble, styles.distanceBubbleBottom]}>
                    <Text style={styles.distanceText}>{formatWordCount(rangeMetrics.bottomDistanceWords)}</Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.wordStack}>
                <WordTiles dimmed={state.status === "revealed"} filled word={state.lowerBound} />
                <Animated.View style={shakeStyle}>
                  <WordTiles
                    cursorIndex={cursorIndex}
                    disabled={Boolean(centerWord) || Boolean(clearingDirection) || state.status !== "playing"}
                    exitingDirection={clearingDirection}
                    letters={centerWord ? undefined : inputLetters}
                    onTilePress={setCursorIndex}
                    placeholders={hintPlaceholders}
                    revealed={state.status === "revealed" || state.status === "won"}
                    word={centerWord}
                  />
                </Animated.View>
                <WordTiles dimmed={state.status === "revealed"} filled word={state.upperBound} />
              </View>
            </View>

            <Text style={styles.alphabetLabel}>Offener Alphabetbereich</Text>
            <AlphabetStrip
              cursorIndex={cursorIndex}
              inputLetters={inputLetters}
              lowerBound={state.lowerBound}
              upperBound={state.upperBound}
            />
          </Animated.View>
        </Animated.View>
      </View>

      <HelpModal {...gameHelp.between} onClose={help.close} visible={help.visible} />
      <ConfirmModal
        confirmLabel="Lösung zeigen"
        message="Die Runde wird beendet und nicht als gewonnen gewertet."
        onCancel={() => setModal(null)}
        onConfirm={revealRound}
        title="Lösung anzeigen?"
        visible={modal === "reveal"}
      />
      <GameResultModal
        personalBest={personalBest.best}
        attempts={state.guesses.length}
        dateKey={dateKey}
        durationMs={elapsedSeconds * 1000}
        gameId="between"
        guesses={state.guesses.map((guess) => guess.word)}
        message={state.status === "won" ? "Wort gefunden." : "Die Lösung wird angezeigt."}
        onFeedback={(rating) => captureEvent(posthog, "game_feedback_submitted", { gameId: "between", dateKey, rating, outcome: state.status })}
        onHome={() => router.replace("/")}
        actionLabel={nextDailyKniffRoute ? "Nächster Tageskniff" : undefined}
        onNext={() => {
          setResultVisible(false);

          if (nextDailyKniffRoute) setTimeout(() => router.replace(nextDailyKniffRoute as never), 0);
          else startNextWord();
        }}
        onShare={() => captureEvent(posthog, "result_shared", { gameId: "between", dateKey, scope: "game", outcome: state.status })}
        onViewed={() => captureEvent(posthog, "result_viewed", { gameId: "between", dateKey, scope: "game", outcome: state.status, success: state.status === "won" })}
        outcome={state.status === "playing" ? undefined : state.status}
        shareText={buildSimpleShareText("Dazwischen", dateKey, state.status, `${state.guesses.length} Versuche · ${formatElapsedTime(elapsedSeconds)}`)}
        solution={state.targetWord}
        success={state.status === "won"}
        stats={[
          { label: "Versuche", value: state.guesses.length },
          { label: "Zeit", value: formatElapsedTime(elapsedSeconds) },
          { label: "Wörter übrig", value: formatWordCount(rangeMetrics.remainingWords) }
        ]}
        title={state.status === "won" ? "Gefunden." : "Aufgelöst."}
        visible={resultVisible && state.status !== "playing"}
      />
    </GameScreenFrame>
  );
}

type WordTilesProps = {
  cursorIndex?: number;
  disabled?: boolean;
  word?: string;
  letters?: readonly string[];
  filled?: boolean;
  dimmed?: boolean;
  onTilePress?: (index: number) => void;
  placeholders?: readonly (string | null)[];
  revealed?: boolean;
  exitingDirection?: Guess["direction"];
};

function WordTiles({ cursorIndex = 0, disabled = true, word, letters: inputLetters, filled = false, dimmed = false, onTilePress, placeholders = [], revealed = false, exitingDirection }: WordTilesProps) {
  const letters = word ? Array.from(displayWord(word)) : inputLetters ?? Array.from({ length: 5 }, () => "");
  const tileLayout = getWordTileLayout(letters.length);
  const flipChanges = Boolean(word) || Boolean(exitingDirection) || filled || revealed;

  return (
    <View style={[styles.tileRow, { gap: tileLayout.gap }]}>
      {letters.map((letter, index) => (
        <FlipWordTile
          cursorIndex={cursorIndex}
          disabled={disabled}
          dimmed={dimmed}
          filled={filled}
          flip={flipChanges}
          index={index}
          key={index}
          letter={letter}
          minHeight={tileLayout.minHeight}
          onPress={() => onTilePress?.(index)}
          placeholder={!word && !letter ? placeholders[index] : null}
          revealed={revealed}
          textSize={tileLayout.fontSize}
        />
      ))}
    </View>
  );
}

type FlipWordTileProps = {
  cursorIndex: number;
  disabled: boolean;
  dimmed: boolean;
  filled: boolean;
  flip: boolean;
  index: number;
  letter: string;
  minHeight: number;
  onPress: () => void;
  placeholder?: string | null;
  revealed: boolean;
  textSize: number;
};

function FlipWordTile({ cursorIndex, disabled, dimmed, filled, flip, index, letter, minHeight, onPress, placeholder, revealed, textSize }: FlipWordTileProps) {
  const [displayLetter, setDisplayLetter] = useState(letter);
  const progress = useSharedValue(1);

  useEffect(() => {
    if (displayLetter === letter) return;

    if (!flip) {
      setDisplayLetter(letter);
      progress.value = 1;
      return;
    }

    const delay = index * TILE_FLIP_DELAY_MS;
    const timeout = setTimeout(() => setDisplayLetter(letter), delay + TILE_FLIP_DURATION_MS / 2);

    progress.value = 0;
    progress.value = withDelay(delay, withTiming(1, { duration: TILE_FLIP_DURATION_MS }));

    return () => clearTimeout(timeout);
  }, [displayLetter, flip, index, letter, progress]);

  const isActive = !disabled && index === cursorIndex;
  const animatedStyle = useAnimatedStyle(() => {
    const scaleY = interpolate(progress.value, [0, 0.5, 1], [1, 0.08, 1]);
    const baseBg = isActive ? tokens.color.primaryLight : tokens.surface.control;
    const baseBorder = isActive ? tokens.color.primary : tokens.color.line;
    const targetColor = isActive ? tokens.color.primaryLight : revealed ? tokens.semantic.correct : filled ? tokens.gameAccent.between : tokens.surface.control;
    const targetBorderColor = isActive ? tokens.color.primary : revealed ? tokens.semantic.correct : filled ? tokens.gameAccent.between : tokens.color.line;
    const backgroundColor = interpolateColor(
      progress.value,
      [0, 0.5, 1],
      [baseBg, baseBg, targetColor]
    );
    const borderColor = interpolateColor(
      progress.value,
      [0, 0.5, 1],
      [baseBorder, baseBorder, targetBorderColor]
    );

    return { backgroundColor, borderColor, transform: [{ scaleY }] };
  });

  return (
    <Animated.View entering={FadeInDown.delay(index * 35).duration(tokens.motion.quick)} style={styles.wordTileShell}>
      <AnimatedPressable
        accessibilityLabel={`Buchstabe ${index + 1}${displayLetter ? `: ${displayLetter.toUpperCase()}` : placeholder ? `, Hinweis ${placeholder.toUpperCase()}` : " leer"}`}
        accessibilityRole="button"
        disabled={disabled}
        onPress={onPress}
        style={[
          styles.wordTile,
          { minHeight },
          filled ? styles.wordTileFilled : styles.wordTileEmpty,
          revealed && styles.wordTileRevealed,
          dimmed && styles.wordTileDimmed,
          animatedStyle,
        ]}
      >
        <Text style={[styles.wordTileText, { fontSize: textSize, minWidth: 12, textAlign: "center" }, filled || revealed ? styles.wordTileTextFilled : styles.wordTileTextEmpty, placeholder && !displayLetter && styles.placeholderText]}>{(displayLetter || placeholder || "").toLocaleUpperCase("de-DE")}</Text>
      </AnimatedPressable>
    </Animated.View>
  );
}

type AlphabetStripProps = {
  cursorIndex: number;
  inputLetters: readonly string[];
  lowerBound: string;
  upperBound: string;
};

function AlphabetStrip({ cursorIndex, inputLetters, lowerBound, upperBound }: AlphabetStripProps) {
  const openLetters = new Set(getOpenAlphabetLetters(lowerBound, upperBound, cursorIndex, inputLetters));

  return (
    <View style={styles.alphabetStrip}>
      {"AÄBCDEFGHIJKLMNOÖPQRSTUÜVWXYZ".split("").map((letter) => {
        const isAvailable = openLetters.has(letter);

        return (
          <AlphabetLetter isAvailable={isAvailable} key={letter} letter={letter} />
        );
      })}
    </View>
  );
}

function AlphabetLetter({ isAvailable, letter }: { isAvailable: boolean; letter: string }) {
  const availability = useSharedValue(isAvailable ? 1 : 0);

  useEffect(() => {
    availability.value = withTiming(isAvailable ? 1 : 0, { duration: tokens.motion.quick });
  }, [availability, isAvailable]);

  const animatedStyle = useAnimatedStyle(() => ({
    color: interpolateColor(availability.value, [0, 1], ["rgba(23, 19, 13, 0.22)", tokens.gameAccent.between])
  }));

  return <AnimatedText style={[styles.alphabetLetter, animatedStyle]}>{letter}</AnimatedText>;
}

const styles = StyleSheet.create({
  keyboard: {
    flex: 1,
    gap: tokens.space.sm
  },
  boardCard: {
    gap: tokens.space.sm,
    padding: tokens.space.md,
    borderRadius: tokens.radius.lg,
    backgroundColor: tokens.color.card,
    shadowColor: tokens.color.primary,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 4
  },
  rangeStats: {
    flexDirection: "row",
    justifyContent: "flex-end"
  },
  statText: {
    color: tokens.color.muted,
    fontSize: tokens.type.small,
    fontWeight: "900"
  },
  boardWrap: {
    flexDirection: "row",
    gap: tokens.space.md,
    alignItems: "center"
  },
  sideRail: {
    width: 64,
    height: BOARD_LINE_HEIGHT,
    alignItems: "center",
    justifyContent: "center"
  },
  distanceBubble: {
    position: "absolute",
    left: 0,
    zIndex: 3,
    minWidth: 46,
    alignItems: "center",
    paddingHorizontal: tokens.space.sm,
    paddingVertical: 4,
    borderRadius: tokens.radius.sm,
    backgroundColor: tokens.gameAccent.between
  },
  distanceBubbleTop: {
    top: -6
  },
  distanceBubbleBottom: {
    bottom: -6
  },
  distanceText: {
    color: "white",
    fontSize: tokens.type.small,
    fontWeight: "900"
  },
  boardLine: {
    width: 6,
    height: BOARD_LINE_HEIGHT,
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.gameAccent.between
  },
  orangeDot: {
    position: "absolute",
    top: 0,
    left: -7,
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
    backgroundColor: tokens.semantic.brandAccent
  },
  wordStack: {
    flex: 1,
    gap: tokens.space.sm
  },
  tileRow: {
    flexDirection: "row"
  },
  wordTileShell: {
    flex: 1,
  },
  wordTile: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: tokens.radius.sm
  },
  wordTileFilled: {
    borderWidth: 2,
    borderColor: tokens.gameAccent.between,
    backgroundColor: tokens.gameAccent.between
  },
  wordTileRevealed: {
    borderWidth: 2,
    borderColor: tokens.semantic.correct,
    backgroundColor: tokens.semantic.correct
  },
  wordTileDimmed: {
    opacity: 0.28
  },
  wordTileEmpty: {
    borderWidth: 2,
    borderColor: tokens.color.line,
    backgroundColor: tokens.surface.control
  },
  wordTileActive: {
    borderColor: tokens.color.primary,
    backgroundColor: tokens.color.primaryLight
  },
  wordTileText: {
    ...tokens.typography.gameLetter,
  },
  wordTileTextFilled: {
    color: "white"
  },
  wordTileTextEmpty: {
    color: tokens.color.ink
  },
  placeholderText: {
    color: tokens.color.muted,
    opacity: 0.45,
  },
  alphabetLabel: {
    color: tokens.color.muted,
    fontSize: tokens.type.small,
    fontWeight: "900"
  },
  alphabetStrip: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6
  },
  alphabetLetter: {
    minWidth: 20,
    color: tokens.gameAccent.between,
    fontSize: tokens.type.small,
    fontWeight: "900",
    textAlign: "center"
  },
});
