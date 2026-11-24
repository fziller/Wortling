import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadWordBlocklist, matchWordBlocklist } from "./pipeline/word-review.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const targetFiles = [
  "src/games/wortleiter/generated/targetWords.ts",
  "src/games/between/generated/targetWords.ts",
  "src/games/wortcode/generated/targetWords.ts",
  "src/games/shared/generated/targetWords7.ts",
];
const targets = new Set(targetFiles.flatMap((file) =>
  [...readFileSync(`${root}/${file}`, "utf8").matchAll(/"([^"]+)"/g)].map((match) => match[1].toLocaleUpperCase("de-DE")),
));
let seed = 271828;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 2 ** 32;
}
function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
const blocklist = await loadWordBlocklist(`${root}/scripts/data/word-blocklist.tsv`);
const unique = new Map();
for (const line of readFileSync(`${root}/scripts/data/crossword-editorial.tsv`, "utf8").split(/\r?\n/).slice(1)) {
  const [word, clue, extra] = line.split("\t");
  if (!word || !clue || extra || !/^[A-ZÄÖÜ]{4,7}$/.test(word) || !targets.has(word) || unique.has(word)) continue;
  if (matchWordBlocklist(word, blocklist) || clue.split(/[^\p{L}]+/u).some((part) => matchWordBlocklist(part, blocklist))) continue;
  if (clue.toLocaleUpperCase("de-DE").includes(word.slice(0, 4))) continue;
  unique.set(word, { word, clues: [clue] });
}
const candidates = [4, 5, 6, 7].flatMap((length) => {
  const words = [...unique.values()].filter((entry) => entry.word.length === length);
  if (words.length < 75) throw new Error(`Only ${words.length} suitable ${length}-letter editorial entries`);
  return words.slice(0, 75);
});
const variants = new Map();
for (const line of readFileSync(`${root}/scripts/data/crossword-clue-variants.tsv`, "utf8").split(/\r?\n/).slice(1)) {
  if (!line) continue;
  const [word, medium, hard, extra] = line.split("\t");
  if (!word || !medium || !hard || extra || variants.has(word)) throw new Error(`Invalid or duplicate clue variants: ${word}`);
  variants.set(word, [medium, hard]);
}
for (const candidate of candidates) {
  const extra = variants.get(candidate.word);
  if (!extra) throw new Error(`Missing clue variants for ${candidate.word}`);
  if (extra.some((clue) => clue.toLocaleUpperCase("de-DE").includes(candidate.word.slice(0, 4)))) {
    throw new Error(`Clue contains answer stem: ${candidate.word}`);
  }
  candidate.clues.push(...extra);
}
const size = 9;
function place(board, entry, row, col, vertical, first = false) {
  const dr = vertical ? 1 : 0, dc = vertical ? 0 : 1;
  const at = (r, c) => board[r]?.[c];
  const endRow = row + dr * (entry.word.length - 1);
  const endCol = col + dc * (entry.word.length - 1);
  if (row < 0 || col < 0 || endRow >= size || endCol >= size) return false;
  if (at(row - dr, col - dc) || at(endRow + dr, endCol + dc)) return false;
  let crossings = 0;
  for (let i = 0; i < entry.word.length; i++) {
    const r = row + dr * i, c = col + dc * i, cell = at(r, c);
    if (cell) {
      if (cell.letter !== entry.word[i] || cell.vertical === vertical || cell.crossed) return false;
      crossings++;
    } else if (at(r + dc, c + dr) || at(r - dc, c - dr)) return false;
  }
  if (!first && crossings !== 1) return false;
  for (let i = 0; i < entry.word.length; i++) {
    const r = row + dr * i, c = col + dc * i;
    if (board[r][c]) board[r][c].crossed = true;
    else board[r][c] = { letter: entry.word[i], vertical, crossed: false };
  }
  return true;
}
const puzzles = [];
const seen = new Set();
for (let attempt = 0; puzzles.length < 500 && attempt < 20000; attempt++) {
  const board = Array.from({ length: size }, () => Array(size).fill(null));
  const options = shuffle(candidates);
  const first = options.pop();
  if (!first || !place(board, first, 4, 0, false, true)) continue;
  const words = [{ ...first, row: 4, col: 0, vertical: false }];
  for (const entry of options) {
    if (words.length === 8) break;
    if (words.some((word) => word.word === entry.word)) continue;
    const placements = [];
    for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) {
      const cell = board[row][col];
      if (!cell || cell.crossed) continue;
      for (let i = 0; i < entry.word.length; i++) {
        if (entry.word[i] !== cell.letter) continue;
        const vertical = !cell.vertical;
        placements.push({ row: row - (vertical ? i : 0), col: col - (vertical ? 0 : i), vertical });
      }
    }
    for (const placement of shuffle(placements)) {
      if (place(board, entry, placement.row, placement.col, placement.vertical)) {
        words.push({ ...entry, ...placement });
        break;
      }
    }
  }
  if (words.length < 8) continue;
  const key = words.map((word) => word.word).sort().join(",");
  if (seen.has(key)) continue;
  seen.add(key);
  const top = Math.min(...words.map((w) => w.row));
  const left = Math.min(...words.map((w) => w.col));
  const bottom = Math.max(...words.map((w) => w.row + (w.vertical ? w.word.length - 1 : 0)));
  const right = Math.max(...words.map((w) => w.col + (w.vertical ? 0 : w.word.length - 1)));
  const difficulties = shuffle([0, 0, 0, 1, 1, 1, 2, 2]);
  puzzles.push({ id: `kreuzwort-v10-${puzzles.length + 1}`, version: 10, rows: bottom - top + 1, cols: right - left + 1, words: words.map((w, index) => ({ word: w.word, clue: w.clues[difficulties[index]], row: w.row - top, col: w.col - left, vertical: w.vertical })) });
}
if (puzzles.length < 500) throw new Error(`Only ${puzzles.length} puzzles generated`);
writeFileSync(`${root}/src/games/kreuzwort/generated/puzzles.ts`, `// Generated by scripts/generate-kreuzwort-puzzles.mjs. Do not edit.\nexport const crosswordPuzzles = ${JSON.stringify(puzzles)} as const;\n`);
console.log(`Generated ${puzzles.length} crossword puzzles from ${candidates.length} entries.`);
