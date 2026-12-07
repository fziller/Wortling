import { describe, expect, it } from "vitest";

import { createFormwortSymbols } from "./formwort/engine";
import { gameHelp } from "./help";
import { evaluateGuess } from "./wortcode/engine";

describe("help examples", () => {
  it("uses the actual Formwort shapes for the displayed word", () => {
    const example = gameHelp.formwort.paragraphs[1];
    expect(createFormwortSymbols(example.letters.join(""))).toEqual(example.shapes);
  });

  it("places the Dazwischen example word between its bounds", () => {
    expect("karte".localeCompare("kasse", "de")).toBeLessThan(0);
    expect("kasse".localeCompare("katze", "de")).toBeLessThan(0);
    expect(gameHelp.between.paragraphs[1].example).toContain("KARTE und KATZE liegt KASSE");
  });

  it("shows Wortcode feedback matching the displayed example", () => {
    const example = gameHelp.wortcode.paragraphs[2].codeExample;
    const result = evaluateGuess(example.answer, example.guess);
    expect(result).toEqual({ exactMatches: example.exact, misplacedMatches: example.misplaced });
    expect(example.guess.length - result.exactMatches - result.misplacedMatches).toBe(example.absent);
  });
});
