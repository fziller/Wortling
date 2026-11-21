import { writeFileSync } from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";
import { resolve } from "node:path";

// Pass the extracted npm package directory for open-crossword-bank 1.0.2.
const directory = process.argv[2];
if (!directory) throw new Error("Pass the extracted open-crossword-bank 1.0.2 package directory");
const pkg = JSON.parse((await import("node:fs")).readFileSync(resolve(directory, "package.json"), "utf8"));
if (pkg.name !== "open-crossword-bank" || pkg.version !== "1.0.2") throw new Error("Expected open-crossword-bank 1.0.2");
const { getEntries } = await import(pathToFileURL(resolve(directory, "esm/de.js")).href);
const entries = [];
for (let length = 3; length <= 7; length++) {
  for (const entry of getEntries({ length, tier: [1, 2], seed: 42 })) {
    const clue = entry.clues.find((item) => item.type === "definition" && item.difficulty <= 3);
    if (clue && /^[A-ZÄÖÜ]{3,7}$/.test(entry.word)) entries.push({ word: entry.word, clue: clue.text });
  }
}
writeFileSync(fileURLToPath(new URL("./data/open-crossword-bank-de.json", import.meta.url)), JSON.stringify(entries));
console.log(`Imported ${entries.length} German entries from open-crossword-bank 1.0.2.`);
