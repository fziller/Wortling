import { describe, expect, it } from "vitest";

import { allowedGuesses } from "./content";
import { applyBetweenHint, compareWords, getBetweenRevealedHintLetters, getOpenAlphabetLetters, getTargetRangeMetrics, submitGuess } from "./engine";
import type { BetweenState } from "./types";

describe("between engine", () => {
  it("counts words between the bounds and target", () => {
    const state: BetweenState = {
      targetWord: allowedGuesses[15],
      lowerBound: allowedGuesses[10],
      upperBound: allowedGuesses[20],
      guesses: [],
      status: "playing"
    };

    expect(getTargetRangeMetrics(state)).toMatchObject({
      topDistanceWords: 4,
      bottomDistanceWords: 4,
      remainingWords: 9
    });
  });

  it("shows available letters for the active input position", () => {
    expect(getOpenAlphabetLetters("insel", "kuppe", 0)).toEqual(["I", "J", "K"]);
    expect(getOpenAlphabetLetters("hanau", "insel", 0)).toEqual(["H", "I"]);
    expect(getOpenAlphabetLetters("insel", "kuppe", 1, ["j", "", "", "", ""])).toEqual("AÄBCDEFGHIJKLMNOÖPQ RSTUÜVWXYZ".replace(" ", "").split(""));
    expect(getOpenAlphabetLetters("insel", "kuppe", 1, ["a", "", "", "", ""])).toEqual([]);
    expect(getOpenAlphabetLetters("hanau", "hanaw", 4, ["h", "a", "n", "a", ""])).toEqual(["Ü", "V"]);
    expect(getOpenAlphabetLetters("rügen", "rumpf", 1, ["r", "", "", "", ""])).toEqual(["U", "Ü"]);
  });

  it("sorts umlauts as distinct letters", () => {
    expect(compareWords("u", "ü")).toBeLessThan(0);
    expect(compareWords("ruder", "rügen")).toBeLessThan(0);
    expect(compareWords("rügen", "rumpf")).toBeLessThan(0);
  });

  it("rejects guesses outside the open range", () => {
    const state: BetweenState = {
      targetWord: "rumpf",
      lowerBound: "rügen",
      upperBound: "zuzug",
      guesses: [],
      status: "playing",
    };

    expect(submitGuess(state, "ruder")).toMatchObject({ ok: false, reason: "Dieses Wort liegt außerhalb des offenen Bereichs.", code: "outside_range" });
  });

  it("tags every rejection with a stable code for local stats", () => {
    const playing: BetweenState = {
      targetWord: "rumpf",
      lowerBound: "aaaab",
      upperBound: "zzzzz",
      guesses: [],
      status: "playing",
    };

    expect(submitGuess({ ...playing, status: "won" }, "insel")).toMatchObject({ code: "round_finished" });
    expect(submitGuess(playing, "haus")).toMatchObject({ code: "wrong_length" });
    expect(submitGuess(playing, "qqqqq")).toMatchObject({ code: "unknown_word" });
    expect(submitGuess({ ...playing, guesses: [{ word: "insel", direction: "after", percent: 50 }] }, "insel")).toMatchObject({ code: "duplicate_word" });
    expect(submitGuess(
      { ...playing, lowerBound: allowedGuesses[0], upperBound: allowedGuesses[20] },
      allowedGuesses[0],
    )).toMatchObject({ code: "outside_range" });
  });

  it("adds random hint positions without repeating them", () => {
    const random = Math.random;
    Math.random = () => 0;
    try {
      const state = applyBetweenHint({ targetWord: "insel", lowerBound: "aaaaa", upperBound: "zzzzz", guesses: [], status: "playing" });
      const next = applyBetweenHint(state);

      expect(state.revealedHintIndices).toEqual([0]);
      expect(next.revealedHintIndices).toEqual([0, 1]);
      expect(getBetweenRevealedHintLetters(next)).toEqual(["i", "n", null, null, null]);
    } finally {
      Math.random = random;
    }
  });
});
