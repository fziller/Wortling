#!/usr/bin/env node
// Builds Letter-Boxed-style boards from reviewed German targets. Runtime reads static output only.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputPath = path.join(appDir, "src/games/wortkasten/generated/puzzles.ts");
const sources = [
  ["src/games/wortleiter/generated/allowedGuesses.ts", "src/games/wortleiter/generated/targetWords.ts"],
  ["src/games/between/generated/allowedGuesses.ts", "src/games/between/generated/targetWords.ts"],
  ["src/games/wortcode/generated/allowedGuesses.ts", "src/games/wortcode/generated/targetWords.ts"],
  ["src/games/shared/generated/allowedGuesses7.ts", "src/games/shared/generated/targetWords7.ts"],
];

function parseArray(source) {
  const match = source.match(/= (\[[\s\S]*?\]) as const/u);
  if (!match) throw new Error("Generated word array not found.");
  return JSON.parse(match[1]);
}

function uniqueLetters(word) { return [...new Set(Array.from(word))]; }
function isUsable(word) { return /^[a-zäöüß]{3,8}$/u.test(word) && uniqueLetters(word).length >= 3; }

function colorSides(words, alphabet) {
  const neighbours = new Map(alphabet.map((letter) => [letter, new Set()]));
  for (const word of words) for (let index = 1; index < word.length; index += 1) {
    const left = word[index - 1]; const right = word[index];
    if (left === right) return null;
    neighbours.get(left)?.add(right); neighbours.get(right)?.add(left);
  }
  const ordered = [...alphabet].sort((left, right) => (neighbours.get(right)?.size ?? 0) - (neighbours.get(left)?.size ?? 0));
  const colors = new Map(); const capacity = [0, 0, 0, 0];
  function assign(index) {
    if (index === ordered.length) return true;
    const letter = ordered[index];
    const blocked = new Set([...neighbours.get(letter) ?? []].map((neighbor) => colors.get(neighbor)));
    for (let color = 0; color < 4; color += 1) {
      if (capacity[color] >= 3 || blocked.has(color)) continue;
      colors.set(letter, color); capacity[color] += 1;
      if (assign(index + 1)) return true;
      colors.delete(letter); capacity[color] -= 1;
    }
    return false;
  }
  if (!assign(0)) return null;
  return [0, 1, 2, 3].map((color) => alphabet.filter((letter) => colors.get(letter) === color).sort());
}

function validOnSides(word, sideByLetter) {
  const chars = Array.from(word);
  return chars.every((letter) => sideByLetter.has(letter)) && chars.every((letter, index) => index === 0 || sideByLetter.get(letter) !== sideByLetter.get(chars[index - 1]));
}

function minimumMoves(words, alphabet) {
  const indexOf = new Map(alphabet.map((letter, index) => [letter, index]));
  const fullMask = (1 << 12) - 1;
  const maskOf = (word) => Array.from(word).reduce((mask, letter) => mask | (1 << indexOf.get(letter)), 0);
  const queue = words.map((word) => ({ word, mask: maskOf(word), moves: 1 }));
  const seen = new Set(queue.map(({ word, mask }) => `${word}:${mask}`));
  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index];
    if (current.mask === fullMask) return current.moves;
    if (current.moves >= 6) continue;
    const last = current.word[current.word.length - 1];
    for (const next of words) {
      if (next[0] !== last) continue;
      const mask = current.mask | maskOf(next); const key = `${next}:${mask}`;
      if (seen.has(key)) continue;
      seen.add(key); queue.push({ word: next, mask, moves: current.moves + 1 });
    }
  }
  return null;
}

const imported = await Promise.all(sources.map(async ([allowedPath, targetsPath]) => ({
  allowed: parseArray(await readFile(path.join(appDir, allowedPath), "utf8")),
  targets: parseArray(await readFile(path.join(appDir, targetsPath), "utf8")),
})));
const allowed = [...new Set(imported.flatMap(({ allowed: words }) => words.filter(isUsable)))].sort();
const targets = [...new Set(imported.flatMap(({ targets: words }) => words.filter(isUsable)))].sort((left, right) => left.length - right.length || left.localeCompare(right, "de"));
const starts = new Map();
for (const word of targets) starts.set(word[0], [...(starts.get(word[0]) ?? []), word]);
const puzzles = []; const usedBoards = new Set();

for (const first of targets) {
  if (puzzles.length >= 120) break;
  for (const second of starts.get(first[first.length - 1]) ?? []) {
    if (new Set([...first, ...second]).size >= 12) continue;
    for (const third of starts.get(second[second.length - 1]) ?? []) {
      const alphabet = [...new Set([...first, ...second, ...third])].sort();
      const boardKey = alphabet.join("");
      if (alphabet.length !== 12 || usedBoards.has(boardKey)) continue;
      const sides = colorSides([first, second, third], alphabet);
      if (!sides?.every((side) => side.length === 3)) continue;
      const sideByLetter = new Map(sides.flatMap((side, index) => side.map((letter) => [letter, index])));
      const candidates = allowed.filter((word) => validOnSides(word, sideByLetter));
      const boardWords = [...new Set([first, second, third, ...candidates])].slice(0, 180);
      if (boardWords.length < 8) continue;
      const moves = minimumMoves(boardWords, alphabet);
      if (!moves || moves > 6) continue;
      puzzles.push({ id: `wortkasten-${boardKey}`, sides, allowedWords: boardWords, solutionWords: [first, second, third], minimumMoves: moves, difficulty: moves <= 3 ? "easy" : moves <= 4 ? "medium" : "hard" });
      usedBoards.add(boardKey); break;
    }
  }
}
if (puzzles.length < 30) throw new Error(`Only ${puzzles.length} Wortkasten puzzles passed validation.`);
await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, `// Generated by scripts/generate-wortkasten-puzzles.mjs. Do not edit by hand.\nexport const generatedWortkastenPuzzles = ${JSON.stringify(puzzles, null, 2)} as const;\n`, "utf8");
console.log(`Generated ${puzzles.length} Wortkasten puzzles.`);
