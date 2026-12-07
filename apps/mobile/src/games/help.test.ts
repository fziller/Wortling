import { describe, expect, it } from "vitest";

import { createFormwortSymbols } from "./formwort/engine";
import { gameHelp } from "./help";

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
});
