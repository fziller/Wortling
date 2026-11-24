import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { classifyWord, isTargetApproved, loadReviewOverrides } from "./word-review.mjs";

describe("editorial solution exclusions", () => {
  it("keeps reviewed words available as guesses but not as targets", async () => {
    const overrides = await loadReviewOverrides(new URL("../data/word-review-overrides.tsv", import.meta.url));
    for (const word of ["hahaha", "blade", "blowjob", "river", "weekly"]) {
      const review = classifyWord({ word, zipf: 4, germanRank: 1, englishWords: new Map(), overrides });
      expect(review.status).toBe("keep-allowed");
      expect(isTargetApproved(review)).toBe(false);
    }
  });

  it("excludes every reviewed word from all generated target tiers", async () => {
    const overrides = await loadReviewOverrides(new URL("../data/word-review-overrides.tsv", import.meta.url));
    const paths = [["wortleiter", ""], ["between", ""], ["wortcode", ""], ["shared", "7"]];
    for (const [game, suffix] of paths) {
      const directory = `../../src/games/${game}/generated`;
      for (const tier of ["targetWords", "erweitertWords", "hartWords"]) {
        const source = await readFile(new URL(`${directory}/${tier}${suffix}.ts`, import.meta.url), "utf8");
        const words = JSON.parse(source.match(/= (\[[\s\S]*?\]) as const/)[1]);
        expect(words.filter((word) => overrides.get(word)?.decision === "keep-allowed")).toEqual([]);
      }
    }
  });
});
