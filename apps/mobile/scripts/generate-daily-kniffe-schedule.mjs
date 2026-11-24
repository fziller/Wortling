#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const startDate = process.env.DAILY_KNIFFE_START ?? "2026-10-22";
const years = 3;
const output = resolve(root, "src/dailyKniffe/generatedSchedule.ts");
const legacyPublishedThrough = "2026-10-25";
const today = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());
const requestedPublishedThrough = process.env.DAILY_KNIFFE_PUBLISHED_THROUGH ?? today;
const publishedThrough = requestedPublishedThrough > today ? requestedPublishedThrough : today;

function readPublishedSchedule() {
  if (!existsSync(output)) throw new Error("Cannot preserve published Daily Kniffe: schedule file is missing.");
  const source = readFileSync(output, "utf8");
  const match = source.match(/export const dailyKniffSchedule = (\{[\s\S]*\}) as const satisfies/u);
  if (!match) throw new Error("Cannot preserve the existing Daily Kniff schedule; generated file format changed.");
  return JSON.parse(match[1]);
}

function words(relativePath) {
  const source = readFileSync(resolve(root, relativePath), "utf8");
  return [...source.matchAll(/"([a-zäöüß]+)"/gu)].map((match) => match[1]);
}

const pools = {
  5: words("src/games/between/generated/targetWords.ts"),
  6: words("src/games/wortcode/generated/targetWords.ts"),
  7: words("src/games/shared/generated/targetWords7.ts"),
};

for (const [length, pool] of Object.entries(pools)) {
  if (pool.length === 0) throw new Error(`No ${length}-letter daily targets found.`);
}

function hash(value) {
  let result = 2166136261;
  for (const char of value) {
    result ^= char.charCodeAt(0);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}

function dateKey(date) {
  return date.toISOString().slice(0, 10);
}

const start = new Date(`${startDate}T12:00:00.000Z`);
const end = new Date(start);
end.setUTCFullYear(end.getUTCFullYear() + years);
end.setUTCDate(end.getUTCDate() - 1);

const gameRotations = [
  ["worttreffer", "formwort", "wortcode"],
  ["anagramm", "galgenwort", "worttreffer"],
  ["formwort", "anagramm", "wortcode"],
  ["galgenwort", "worttreffer", "formwort"],
  ["wortcode", "galgenwort", "anagramm"],
];
const cooldownDays = 14;
const roles = [
  [5, 6, 7],
  [6, 7, 5],
  [7, 5, 6],
];
const difficulties = { 5: "easy", 6: "medium", 7: "hard" };
const contentVersions = { worttreffer: 10, formwort: 9, wortcode: 10, galgenwort: 9, anagramm: 6 };
if (process.env.DAILY_KNIFFE_REBUILD === "1") {
  throw new Error("Rebuilding the Daily Kniffe schedule is disabled to protect published puzzles.");
}
const rows = readPublishedSchedule();

// Preserve every existing entry through today; only future placeholders may change.
for (const [key, row] of Object.entries(rows)) {
  if (key > publishedThrough && row.scheduleVersion === 1) delete rows[key];
}

// Future rows whose answer is no longer in the current pool (e.g. removed by the
// content-policy blocklist) must be re-drawn. Published dates stay immutable.
const poolSets = new Map(Object.entries(pools).map(([length, words]) => [Number(length), new Set(words)]));
for (const key of Object.keys(rows)) {
  if (key <= publishedThrough) continue;
  const row = rows[key];
  const stale = row.puzzles.some((puzzle) => !poolSets.get(puzzle.wordLength)?.has(puzzle.answer));
  if (stale) delete rows[key];
}

const recentAnswersByGame = new Map();

for (const dateKey of Object.keys(rows).sort()) {
  for (const puzzle of rows[dateKey].puzzles) {
    const recent = recentAnswersByGame.get(puzzle.gameId) ?? [];
    recentAnswersByGame.set(puzzle.gameId, [...recent, puzzle.answer].slice(-cooldownDays));
  }
}

for (let cursor = new Date(start), day = 0; cursor <= end; cursor.setUTCDate(cursor.getUTCDate() + 1), day += 1) {
  const key = dateKey(cursor);
  // Published dates and generated v2 dates are immutable.
  if (rows[key]) continue;
  const lengths = roles[day % roles.length];
  const games = key <= legacyPublishedThrough
    ? ["worttreffer", "formwort", "wortcode"]
    : gameRotations[day % gameRotations.length];
  const puzzles = games.map((gameId, index) => {
    const wordLength = lengths[index];
    const pool = pools[wordLength];
    const recent = recentAnswersByGame.get(gameId) ?? [];
    let answer;
    for (let offset = 0; offset < pool.length; offset += 1) {
      const candidate = pool[(hash(`${key}:${gameId}:daily-kniffe-v2`) + offset) % pool.length];
      if (!recent.includes(candidate)) {
        answer = candidate;
        break;
      }
    }
    if (!answer) throw new Error(`No ${gameId} Daily candidate outside the ${cooldownDays}-day cooldown.`);
    recentAnswersByGame.set(gameId, [...recent, answer].slice(-cooldownDays));
    return {
      gameId,
      puzzleId: `daily-v${key <= legacyPublishedThrough ? 1 : 2}:${key}:${gameId}`,
      answer,
      wordLength,
      difficulty: difficulties[wordLength],
      contentVersion: contentVersions[gameId],
    };
  });
  rows[key] = { dateKey: key, scheduleVersion: key <= legacyPublishedThrough ? 1 : 2, puzzles };
}

writeFileSync(
  output,
  `// Generated by scripts/generate-daily-kniffe-schedule.mjs. Do not edit by hand.\n` +
    `import type { ScheduledDailyKniff } from "./schedule";\n\n` +
    `export const dailyKniffSchedule = ${JSON.stringify(rows, null, 2)} as const satisfies Record<string, ScheduledDailyKniff>;\n`,
);

console.log(`Generated ${Object.keys(rows).length} immutable Daily Kniff bundles (${startDate} to ${dateKey(end)}).`);
