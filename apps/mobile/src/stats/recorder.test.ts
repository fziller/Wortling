import { beforeEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({
  addEvent: vi.fn().mockResolvedValue(undefined),
  addGuess: vi.fn().mockResolvedValue(undefined),
  createSession: vi.fn().mockResolvedValue({ id: 1 }),
  findResumableSession: vi.fn().mockResolvedValue(null),
  finishPostLossSession: vi.fn().mockResolvedValue(undefined),
  finishSession: vi.fn().mockResolvedValue(undefined),
  markContinuedAfterLoss: vi.fn().mockResolvedValue(undefined),
  updateSessionProgress: vi.fn().mockResolvedValue(undefined),
}));
const recordEasyRoundStart = vi.hoisted(() => vi.fn());

vi.mock("react", () => ({
  useRef: (value: unknown) => ({ current: value }),
  useEffect: () => undefined,
}));
vi.mock("react-native", () => ({ AppState: { addEventListener: () => ({ remove: () => undefined }) } }));
vi.mock("./repository", () => repository);
vi.mock("@/onboarding/easyRounds", () => ({ recordEasyRoundStart }));

import { useGameRecorder } from "./recorder";

const round = { gameId: "wortleiter", playDate: "2026-10-26", puzzleId: "wortleiter-test", gameVersion: 6, wordLength: 4 };

describe("game recorder queue", () => {
  beforeEach(() => vi.clearAllMocks());

  it("passes free and daily round scopes to the introductory counter once per start", () => {
    const recorder = useGameRecorder();
    recorder.start(round);
    recorder.start(round);
    expect(recordEasyRoundStart).toHaveBeenCalledOnce();
    expect(recordEasyRoundStart).toHaveBeenCalledWith("wortleiter", "wortleiter-test", undefined);

    recorder.start({ ...round, puzzleId: "daily-test", roundScope: "daily" });
    expect(recordEasyRoundStart).toHaveBeenLastCalledWith("wortleiter", "daily-test", "daily");
  });

  it("persists a winning guess before the completed session", async () => {
    const recorder = useGameRecorder();
    recorder.start(round);
    recorder.recordAcceptedGuess("nest");
    recorder.finish("won");

    await vi.waitFor(() => expect(repository.finishSession).toHaveBeenCalledOnce());
    expect(repository.addGuess).toHaveBeenCalledWith(1, expect.objectContaining({ word: "nest", valid: true }));
    expect(repository.finishSession).toHaveBeenCalledWith(1, "won", expect.objectContaining({ attemptCount: 1 }));
    expect(repository.addGuess.mock.invocationCallOrder[0]).toBeLessThan(repository.finishSession.mock.invocationCallOrder[0]);
  });

  it("notifies the caller only after the winning session is saved", async () => {
    const recorder = useGameRecorder();
    const onSaved = vi.fn();
    recorder.start(round);
    recorder.recordAcceptedGuess("nest");
    recorder.finish("won", onSaved);
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledWith(1));
    expect(repository.finishSession.mock.invocationCallOrder[0]).toBeLessThan(onSaved.mock.invocationCallOrder[0]);
  });

  it("persists a finishing hint before the completed session", async () => {
    const recorder = useGameRecorder();
    recorder.start(round);
    recorder.recordHint({ wordAdded: "nest" });
    recorder.finish("won");

    await vi.waitFor(() => expect(repository.finishSession).toHaveBeenCalledOnce());
    expect(repository.addEvent).toHaveBeenCalledWith(expect.objectContaining({ type: "hint_used" }));
    expect(repository.finishSession).toHaveBeenCalledWith(1, "won", expect.objectContaining({ hintCount: 1 }));
  });

  it("persists game-specific metadata for an invalid guess without storing its word", async () => {
    const recorder = useGameRecorder();
    recorder.start(round);
    recorder.recordRejectedGuess("Kein gültiges Wort.", "nest", { rule: "dictionary", letterCount: 4 });

    await vi.waitFor(() => expect(repository.addGuess).toHaveBeenCalledOnce());
    expect(repository.addGuess).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ word: undefined, valid: false, duplicate: false, gameData: { rule: "dictionary", letterCount: 4 } }),
    );
  });

  it("keeps duplicate words and their game-specific metadata", async () => {
    const recorder = useGameRecorder();
    recorder.start(round);
    recorder.recordRejectedGuess("Schon versucht.", "nest", { rule: "duplicate" });

    await vi.waitFor(() => expect(repository.addGuess).toHaveBeenCalledOnce());
    expect(repository.addGuess).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ word: "nest", valid: false, duplicate: true, gameData: { rule: "duplicate" } }),
    );
  });

  it("keeps rejected guesses without metadata backwards compatible", async () => {
    const recorder = useGameRecorder();
    recorder.start(round);
    recorder.recordRejectedGuess("Kein gültiges Wort.", "nest");

    await vi.waitFor(() => expect(repository.addGuess).toHaveBeenCalledOnce());
    expect(repository.addGuess).toHaveBeenCalledWith(1, expect.objectContaining({ gameData: undefined }));
  });
});
