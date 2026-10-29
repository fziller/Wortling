import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";

export const ENGLISH_FREQUENCY_URL = "https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/en/en_50k.txt";
export const ENGLISH_FREQUENCY_SHA256 = "5351ff405b1126ef555791dd4d9798a48e3e9a501a9fc481a9da957752cfb458";
export const REJECT_AMBIGUOUS_ENGLISH_WORDS = true;

export function normalizeWord(word) {
  return String(word ?? "")
    .normalize("NFC")
    .trim()
    .toLocaleLowerCase("de-DE")
    .replace(/ß/g, "ss");
}

export async function exists(filePath) {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function ensureEnglishFrequencyList(cachePath) {
  if (await exists(cachePath)) {
    await assertEnglishFrequencyIntegrity(cachePath);
    return;
  }

  const response = await fetch(ENGLISH_FREQUENCY_URL);
  if (!response.ok) throw new Error(`Failed to download English frequency data: ${response.status} ${response.statusText}`);

  await mkdir(path.dirname(cachePath), { recursive: true });
  await writeFile(cachePath, await response.text(), "utf8");
  await assertEnglishFrequencyIntegrity(cachePath);
}

async function assertEnglishFrequencyIntegrity(cachePath) {
  const contents = await readFile(cachePath);
  const actual = createHash("sha256").update(contents).digest("hex");
  if (actual !== ENGLISH_FREQUENCY_SHA256) {
    throw new Error(`English frequency source changed unexpectedly at ${ENGLISH_FREQUENCY_URL}. Expected SHA-256 ${ENGLISH_FREQUENCY_SHA256}, got ${actual}. Review and intentionally update the pinned hash before generating word data.`);
  }
}

export async function loadEnglishWords(cachePath) {
  await ensureEnglishFrequencyList(cachePath);
  const words = new Map();
  const lines = (await readFile(cachePath, "utf8")).split("\n");
  for (const [index, line] of lines.entries()) {
    const [rawWord] = line.trim().split(/\s+/, 1);
    const word = normalizeWord(rawWord);
    if (/^[a-z]+$/.test(word) && !words.has(word)) words.set(word, index + 1);
  }
  return words;
}

export async function loadReviewOverrides(filePath) {
  const decisions = new Map();
  if (!(await exists(filePath))) return decisions;

  const lines = (await readFile(filePath, "utf8")).split("\n");
  for (const [index, line] of lines.entries()) {
    if (!line.trim() || line.startsWith("#") || (index === 0 && line.startsWith("word\t"))) continue;
    const [rawWord, decision, note = ""] = line.split("\t");
    const word = normalizeWord(rawWord);
    if (!word || !["keep-target", "keep-allowed", "block"].includes(decision)) {
      throw new Error(`Invalid word-review override at ${filePath}:${index + 1}. Expected word<TAB>keep-target|keep-allowed|block<TAB>note.`);
    }
    decisions.set(word, { decision, note });
  }
  return decisions;
}

// Content-policy blocklist: insults, slurs, vulgarity. Loaded from word-blocklist.tsv.
// Terms are normalized with the same normalizeWord as gameplay words, so a natural-German
// term like "miststück" matches the stored "miststuck" (ß->ss) and vice versa.
// Returns null when the word is clean, else { scope, term, category } for the report.
export async function loadWordBlocklist(filePath) {
  const substrings = []; // [{ term, category }] — substring terms, checked with .includes()
  const exact = new Map(); // normalized term -> category
  if (!(await exists(filePath))) return { substrings, exact };

  const lines = (await readFile(filePath, "utf8")).split("\n");
  for (const line of lines) {
    if (!line.trim() || line.startsWith("#") || line.startsWith("term\t")) continue;
    const [rawTerm, scope, category = "", note = ""] = line.split("\t");
    const term = normalizeWord(rawTerm);
    if (!term || !["substring", "exact"].includes(scope)) {
      throw new Error(`Invalid word-blocklist entry in ${filePath}. Expected term<TAB>substring|exact<TAB>category<TAB>note, got: ${line}`);
    }
    if (scope === "exact") {
      exact.set(term, category || "content policy");
    } else {
      substrings.push({ term, category: category || "content policy" });
    }
  }
  return { substrings, exact };
}

// Match a normalized gameplay word against the content-policy blocklist.
// Returns null (clean) or { scope, term, category }.
export function matchWordBlocklist(word, blocklist) {
  if (!blocklist) return null;
  const w = normalizeWord(word);
  const exactCategory = blocklist.exact.get(w);
  if (exactCategory) return { scope: "exact", term: w, category: exactCategory };
  for (const { term, category } of blocklist.substrings) {
    if (w.includes(term)) return { scope: "substring", term, category };
  }
  return null;
}

export function classifyWord({ word, zipf, germanRank, englishWords, overrides, blocklist }) {
  // Content policy wins over manual overrides: a blocked word is never gameplay vocabulary.
  const blocked = matchWordBlocklist(word, blocklist);
  if (blocked) return { status: "blocked", reason: `content policy (${blocked.category}: ${blocked.term})` };

  const override = overrides.get(word)?.decision ?? null;
  if (override === "block") return { status: "blocked", reason: "manual block" };
  if (override === "keep-target") return { status: "keep-target", reason: "manual keep-target" };
  if (override === "keep-allowed") return { status: "keep-allowed", reason: "manual keep-allowed" };

  const englishRank = englishWords.get(word);
  if (!englishRank) return { status: "approved", reason: "no English frequency-list match" };
  if (zipf <= 1 || !germanRank) return { status: "blocked", reason: "English frequency-list match without SUBTLEX-DE frequency" };

  const EnglishDominance = germanRank / englishRank;
  if (EnglishDominance >= 30) return { status: "blocked", reason: `English frequency dominates German usage (${EnglishDominance.toFixed(1)}× rank ratio)` };
  if (EnglishDominance >= 8 && REJECT_AMBIGUOUS_ENGLISH_WORDS) return { status: "blocked", reason: `English frequency substantially exceeds German usage (${EnglishDominance.toFixed(1)}× rank ratio)` };
  if (EnglishDominance >= 8) return { status: "review", reason: `English frequency substantially exceeds German usage (${EnglishDominance.toFixed(1)}× rank ratio)` };
  return { status: "approved", reason: "German frequency is comparable to English usage" };
}

export function isTargetApproved(classification) {
  return classification.status === "approved" || classification.status === "keep-target";
}
