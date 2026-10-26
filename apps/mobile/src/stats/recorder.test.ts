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

vi.mock("react", () => ({
  useRef: (value: unknown) => ({ current: value }),
  useEffect: () => undefined,
}));
vi.mock("react-native", () => ({ AppState: { addEventListener: () => ({ remove: () => undefined }) } }));
vi.mock("./repository", () => repository);

import { useGameRecorder } from "./recorder";

const round = { gameId: "wortleiter", playDate: "2026-10-26", puzzleId: "wortleiter-test", gameVersion: 6, wordLength: 4 };

describe("game recorder queue", () => {
  beforeEach(() => vi.clearAllMocks());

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

  it("persists a finishing hint before the completed session", async () => {
    const recorder = useGameRecorder();
    recorder.start(round);
    recorder.recordHint({ wordAdded: "nest" });
    recorder.finish("won");

    await vi.waitFor(() => expect(repository.finishSession).toHaveBeenCalledOnce());
    expect(repository.addEvent).toHaveBeenCalledWith(expect.objectContaining({ type: "hint_used" }));
    expect(repository.finishSession).toHaveBeenCalledWith(1, "won", expect.objectContaining({ hintCount: 1 }));
  });
});
