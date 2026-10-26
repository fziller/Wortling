import { describe, expect, it } from "vitest";

import { doppelPuzzles } from "./content";
import { createDoppelState, normalizeDoppelGuess, revealDoppelSolution, submitDoppelGuess, unlockDoppelHint } from "./engine";

describe("doppel engine", () => {
  it("normalizes whitespace and casing without ASCII-folding umlauts", () => {
    expect(normalizeDoppelGuess("  SPIEL ")).toBe("spiel");
    expect(normalizeDoppelGuess(" Tür ")).toBe("tür");
  });

  it("wins with a known solution", () => {
    const puzzle = doppelPuzzles[0];
    const result = submitDoppelGuess(puzzle, createDoppelState(puzzle), "spiel");

    expect(result.ok).toBe(true);
    expect(result.state.status).toBe("won");
  });

  it("does not count the same wrong guess twice", () => {
    const puzzle = doppelPuzzles[0];
    const first = submitDoppelGuess(puzzle, createDoppelState(puzzle), "haus");
    const second = submitDoppelGuess(puzzle, first.state, "haus");

    expect(first.state.guesses).toEqual(["haus"]);
    expect(second.state.guesses).toEqual(["haus"]);
    expect(second.ok).toBe(false);
  });

  it("tags every rejection with a stable code for local stats", () => {
    const puzzle = doppelPuzzles[0];
    const playing = createDoppelState(puzzle);
    const duplicateState = submitDoppelGuess(puzzle, playing, "haus").state;

    expect(submitDoppelGuess(puzzle, { ...playing, status: "won" }, "spiel")).toMatchObject({ code: "round_finished" });
    expect(submitDoppelGuess(puzzle, playing, "  ")).toMatchObject({ code: "empty_guess" });
    expect(submitDoppelGuess(puzzle, duplicateState, "HAUS")).toMatchObject({ code: "duplicate_guess" });
    expect(submitDoppelGuess(puzzle, playing, "haus")).toMatchObject({ code: "unknown_solution" });
  });

  it("reports which solution matched for future multi-solution puzzles", () => {
    const puzzle = {
      ...doppelPuzzles[0],
      solutions: [
        doppelPuzzles[0].solutions[0],
        { answer: "Partie", leftCompound: "Kinderpartie", rightCompound: "Partieplatz" },
      ],
    };
    const result = submitDoppelGuess(puzzle, createDoppelState(puzzle), "partie");

    expect(result).toMatchObject({ ok: true, solutionIndex: 1, solution: { answer: "Partie" } });
  });

  it("unlocks hints and reveals without winning", () => {
    const puzzle = doppelPuzzles[0];
    const hinted = unlockDoppelHint(puzzle, createDoppelState(puzzle));
    const revealed = revealDoppelSolution(puzzle, hinted);

    expect(hinted.unlockedHints).toBe(1);
    expect(revealed.status).toBe("revealed");
  });
});
