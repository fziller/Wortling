#!/usr/bin/env node
// Builds Letter-Boxed-style boards from reviewed German targets. Runtime reads static output only.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputPath = path.join(appDir, "src/games/wortkasten/generated/puzzles.ts");
const allowedWordsOutputPath = path.join(appDir, "src/games/wortkasten/generated/allowedWords.ts");
const sources = [
  ["src/games/wortleiter/generated/allowedGuesses.ts", "src/games/wortleiter/generated/targetWords.ts"],
  ["src/games/between/generated/allowedGuesses.ts", "src/games/between/generated/targetWords.ts"],
  ["src/games/wortcode/generated/allowedGuesses.ts", "src/games/wortcode/generated/targetWords.ts"],
  ["src/games/shared/generated/allowedGuesses7.ts", "src/games/shared/generated/targetWords7.ts"],
  ["src/games/wabenwort/generated/8/allowedGuesses.ts", "src/games/wabenwort/generated/8/targetWords.ts"],
  ["src/games/wabenwort/generated/9/allowedGuesses.ts", "src/games/wabenwort/generated/9/targetWords.ts"],
  ["src/games/wabenwort/generated/10/allowedGuesses.ts", "src/games/wabenwort/generated/10/targetWords.ts"],
  ["src/games/wabenwort/generated/11/allowedGuesses.ts", "src/games/wabenwort/generated/11/targetWords.ts"],
  ["src/games/wabenwort/generated/12/allowedGuesses.ts", "src/games/wabenwort/generated/12/targetWords.ts"],
];

function parseArray(source) {
  const match = source.match(/= (\[[\s\S]*?\]) as const/u);
  if (!match) throw new Error("Generated word array not found.");
  return JSON.parse(match[1]);
}

function uniqueLetters(word) { return [...new Set(Array.from(word))]; }
function isUsable(word) { return /^[a-zäöüß]{4,12}$/u.test(word) && uniqueLetters(word).length >= 3; }
function isTargetUsable(word) { return /^[a-zäöüß]{4,10}$/u.test(word) && uniqueLetters(word).length >= 3; }

function colorSideLayouts(words, alphabet, maximum = 4) {
  const neighbours = new Map(alphabet.map((letter) => [letter, new Set()]));
  for (const word of words) for (let index = 1; index < word.length; index += 1) {
    const left = word[index - 1]; const right = word[index];
    if (left === right) return [];
    neighbours.get(left)?.add(right); neighbours.get(right)?.add(left);
  }
  const ordered = [...alphabet].sort((left, right) => (neighbours.get(right)?.size ?? 0) - (neighbours.get(left)?.size ?? 0));
  const colors = new Map(); const capacity = [0, 0, 0, 0];
  const layouts = [];
  const layoutKeys = new Set();
  function assign(index) {
    if (layouts.length >= maximum) return;
    if (index === ordered.length) {
      const layout = [0, 1, 2, 3].map((color) => alphabet.filter((letter) => colors.get(letter) === color).sort());
      const key = boardKey(layout);
      if (!layoutKeys.has(key)) {
        layoutKeys.add(key);
        layouts.push(layout);
      }
      return;
    }
    const letter = ordered[index];
    const blocked = new Set([...neighbours.get(letter) ?? []].map((neighbor) => colors.get(neighbor)));
    for (let color = 0; color < 4; color += 1) {
      if (capacity[color] >= 3 || blocked.has(color)) continue;
      colors.set(letter, color); capacity[color] += 1;
      assign(index + 1);
      colors.delete(letter); capacity[color] -= 1;
    }
  }
  assign(0);
  return layouts;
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
const targets4_10 = [...new Set(imported.flatMap(({ targets: words }) => words.filter(isTargetUsable)))].sort((a,b)=>a.localeCompare(b,"de"));

// Precompute adjacency for target chains (4-10 words)
const adj = new Map();
for (const w of targets4_10) {
  const first = w[0];
  if (!adj.has(first)) adj.set(first, []);
  adj.get(first).push(w);
}
for (const [k, arr] of adj) arr.sort((a,b)=>a.localeCompare(b,"de"));

function boardKey(sides) {
  return sides.map((s) => [...s].sort()).sort((a,b) => a.join(",").localeCompare(b.join(","),"de")).map((s) => s.join(",")).join("|");
}

const puzzles = [];
const usedBoards = new Set();
const usedLetterSets = new Set();

// Deterministic PRNG so content regeneration stays reproducible across builds.
function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function seededShuffle(items, seed) {
  const shuffled = [...items];
  const random = mulberry32(seed);
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
  }
  return shuffled;
}
function letterSetKey(sides) { return sides.flat().sort().join(""); }

// Fast deterministic search: for each first word, DFS up to 5 words, prune at >12 unique or depth>5.
// Start words are shuffled so boards cover many distinct letter sets; a board is
// only kept when its 12-letter set has never been used (side layouts alone are
// not enough variety — players perceive a repeated letter set as the same board).
const shuffledTargets = seededShuffle(targets4_10, 20261028);
for (const first of shuffledTargets) {
  if (puzzles.length >= 360) break;
  let boardsFromFirstWord = 0;
  let stackBudget = 4000;
  const stack = [{ chain: [first], uniqueSet: new Set(first), depth: 1 }];
  while (stack.length > 0) {
    if (stackBudget-- <= 0) break;
    const curr = stack.pop();
    const chain = curr.chain;
    const uniqueSet = curr.uniqueSet;
    const depth = curr.depth;
    if (depth >= 3 && depth <= 5 && uniqueSet.size === 12) {
      const alphabet = [...uniqueSet].sort();
      const prefixLetters = new Set(chain.slice(0, -1).flatMap((word) => Array.from(word)));
      if (prefixLetters.size === 12) continue;
      const setKey = [...uniqueSet].sort().join("");
      // Only ever keep boards whose 12-letter set is new; at most two boards per
      // start word so one start word cannot flood the pool.
      if (usedLetterSets.has(setKey) || boardsFromFirstWord >= 2) continue;
      for (const sides of colorSideLayouts(chain, alphabet)) {
        if (!sides.every((side) => side.length === 3)) continue;
        const key = boardKey(sides);
        if (!usedBoards.has(key)) {
          const sideByLetter = new Map(sides.flatMap((side, index) => side.map((letter) => [letter, index])));
          // Early exit: the solver only uses up to 180 extra words, so stop
          // scanning the full dictionary after that many matches.
          const candidates = [];
          for (const word of allowed) {
            if (validOnSides(word, sideByLetter)) {
              candidates.push(word);
              if (candidates.length >= 180) break;
            }
          }
          const solverWords = [...new Set([...chain, ...candidates.slice(0, 180)])];
          if (solverWords.length >= 8) {
            const moves = minimumMoves(solverWords, alphabet);
            if (moves && moves <= 6) {
              puzzles.push({
                id: `wortkasten-${alphabet.join("")}-${boardKey(sides)}`,
                sides,
                solutionWords: [...chain],
                minimumMoves: moves,
                difficulty: moves <= 3 ? "easy" : moves <= 4 ? "medium" : "hard",
              });
              usedBoards.add(key);
              usedLetterSets.add(setKey);
              boardsFromFirstWord += 1;
              // One letter set equals one board: extra side layouts of the same
              // set would look like "the same board" to players.
              if (puzzles.length >= 360) { stack.length = 0; break; }
              break;
            }
          }
        }
      }
      if (puzzles.length >= 360) break;
    }
    if (depth >= 5) continue;
    const lastChar = chain[chain.length - 1][chain[chain.length - 1].length - 1];
    const nextWords = adj.get(lastChar) ?? [];
    // Iterate reversed so stack pop gives sorted order (deterministic)
    for (let i = nextWords.length - 1; i >= 0; i--) {
      const next = nextWords[i];
      const combined = new Set(uniqueSet);
      for (const ch of next) combined.add(ch);
      if (combined.size > 12) continue;
      // Prevent duplicate words in canonical chain
      if (chain.includes(next)) continue;
      const newChain = [...chain, next];
      stack.push({ chain: newChain, uniqueSet: combined, depth: depth + 1 });
    }
  }
}

if (puzzles.length < 360) throw new Error(`Only ${puzzles.length} Wortkasten puzzles passed validation (minimum 360).`);
const distinctLetterSets = new Set(puzzles.map((puzzle) => letterSetKey(puzzle.sides)));
if (distinctLetterSets.size < 300) throw new Error(`Only ${distinctLetterSets.size} distinct 12-letter sets for ${puzzles.length} puzzles (minimum 300).`);
puzzles.sort((a,b) => a.id.localeCompare(b.id,"de"));
const output = puzzles.slice(0, Math.max(360, puzzles.length));
await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, `// Generated by scripts/generate-wortkasten-puzzles.mjs. Do not edit by hand.\nexport const generatedWortkastenPuzzles = ${JSON.stringify(output, null, 2)} as const;\n`, "utf8");
// Keep validation complete without importing every game dictionary at runtime.
// A word is included when it fits at least one released board; words that fit
// none can never be entered, so omitting them does not change acceptance.
const validationWords = new Set();
for (const puzzle of output) {
  const sideByLetter = new Map(puzzle.sides.flatMap((side, index) => side.map((letter) => [letter, index])));
  for (const word of allowed) if (validOnSides(word, sideByLetter)) validationWords.add(word);
}
const sortedValidationWords = [...validationWords].sort((left, right) => left.localeCompare(right, "de"));
const hintWordRanges = {};
for (let index = 0; index < sortedValidationWords.length; index += 1) {
  const letter = sortedValidationWords[index][0];
  const range = hintWordRanges[letter];
  if (range) range[1] = index + 1;
  else hintWordRanges[letter] = [index, index + 1];
}
await writeFile(allowedWordsOutputPath, `// Generated by scripts/generate-wortkasten-puzzles.mjs. Do not edit by hand.\n// Every word below is playable on at least one shipped Wortkasten board.\nexport const generatedWortkastenAllowedWords = ${JSON.stringify(sortedValidationWords)} as const;\n// Ranges avoid scanning the whole validation dictionary when a hint must start with a known letter.\nexport const generatedWortkastenHintWordRanges = ${JSON.stringify(hintWordRanges)} as const;\n`, "utf8");
console.log(`Generated ${output.length} Wortkasten puzzles across ${distinctLetterSets.size} distinct letter sets and ${sortedValidationWords.length} validation words.`);
