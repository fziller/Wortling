import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = new Map(process.argv.slice(2).map((arg) => {
  const [key, value = ""] = arg.replace(/^--/, "").split("=");
  return [key, value];
}));
const generatedDir = path.resolve(appDir, "src/games/wortleiter/generated");
const version = Number(args.get("version") ?? 8);
const WORD_LENGTH = 4;

// Familiar words players recognise as start/end points. The graph itself is the
// full accepted dictionary (core + bio), so paths may run through any valid word.
const COMMON_ENDPOINTS = new Set([
  "acht", "ader", "affe", "auge", "auto", "bach", "bahn", "ball", "bank", "bart", "baum", "bein", "berg", "bier", "bild", "blut", "boot", "brot", "buch", "bund", "dach", "dame", "dorf", "duft", "ecke", "ente", "erde", "fach", "fall", "feld", "fell", "fest", "film", "foto", "frau", "geld", "glas", "gras", "hand", "haus", "haut", "hemd", "herz", "holz", "hund", "jahr", "kind", "kino", "kopf", "korn", "kuss", "land", "laut", "lied", "luft", "mahl", "mais", "maus", "meer", "mehl", "mond", "mund", "name", "nase", "nest", "obst", "ofen", "park", "pass", "pilz", "plan", "rand", "ring", "rose", "saat", "saft", "sand", "satz", "seen", "sohn", "star", "teil", "tier", "wald", "wand", "welt", "wind", "wolf", "wort", "zahl", "zahn", "zeit", "zelt", "ziel", "zoll", "zorn",
  "akku", "atem", "bett", "blei", "chor", "damm", "darm", "dieb", "echo", "efeu", "elch", "farn", "fels", "flut", "flug", "gift", "gold", "gurt", "hahn", "hanf", "hase", "heck", "heer", "heft", "held", "helm", "herd", "hirn", "horn", "huhn", "joch", "kanu", "keks", "kerl", "kinn", "kran", "krug", "kurs", "lamm", "laub", "lehm", "löwe", "mann", "menü", "milz", "mist", "mofa", "mohn", "moor", "moos", "mord", "müll", "napf", "neid", "nerz", "netz", "opal", "pech", "pelz", "pfad", "pfau", "puls", "puma", "rabe", "raum", "rest", "riff", "rind", "rost", "ruhm", "saal", "sekt", "senf", "sofa", "stab", "stil", "taft", "takt", "teig", "test", "tuch", "turm", "uran", "urin", "wert", "west", "wirt", "witz", "wurm", "zart", "zaun", "zimt", "zinn", "zoff", "zopf",
]);

const collator = new Intl.Collator("de-DE", { sensitivity: "variant" });

function parseArray(source, exportName) {
  const match = source.match(new RegExp(`export const ${exportName} = (\\[[\\s\\S]*?\\]) as const;`));
  if (!match) throw new Error(`Missing ${exportName}`);
  return JSON.parse(match[1]);
}

function parseObject(source, exportName) {
  const match = source.match(new RegExp(`export const ${exportName} = (\\{[\\s\\S]*?\\}) as const;`));
  if (!match) throw new Error(`Missing ${exportName}`);
  return JSON.parse(match[1]);
}

function lengthOf(word) {
  return Array.from(word).length;
}

function hammingDistance(a, b) {
  let distance = 0;
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) distance += 1;
  }
  return distance;
}

const coreAllowed = parseArray(await readFile(path.join(generatedDir, "allowedGuesses.ts"), "utf8"), "generatedAllowedGuesses");
// Same union the app uses at runtime: core guesses plus the bio pack.
const bioAllowed = parseObject(
  await readFile(path.resolve(appDir, "src/games/packs/bio/generated/bioTargets.ts"), "utf8"),
  "bioAllowedWordsByLength",
)[WORD_LENGTH] ?? [];
const accepted = [...new Set([...coreAllowed, ...bioAllowed])]
  .filter((word) => lengthOf(word) === WORD_LENGTH)
  .sort(collator.compare);
const acceptedSet = new Set(accepted);

const endpoints = [...COMMON_ENDPOINTS].filter((word) => acceptedSet.has(word)).sort(collator.compare);

// Pattern buckets over the full accepted graph: hints, user guesses and the
// precomputed distances all run on exactly this word set.
const buckets = new Map();
for (const word of accepted) {
  for (let index = 0; index < WORD_LENGTH; index += 1) {
    const pattern = `${word.slice(0, index)}_${word.slice(index + 1)}`;
    const bucket = buckets.get(pattern) ?? [];
    bucket.push(word);
    buckets.set(pattern, bucket);
  }
}

function neighbors(word) {
  const result = new Set();
  for (let index = 0; index < WORD_LENGTH; index += 1) {
    for (const candidate of buckets.get(`${word.slice(0, index)}_${word.slice(index + 1)}`) ?? []) {
      if (candidate !== word) result.add(candidate);
    }
  }
  return result;
}

function distancesFrom(start, maxSteps) {
  const distance = new Map([[start, 0]]);
  const queue = [start];

  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index];
    const steps = distance.get(current);
    if (steps >= maxSteps) continue;
    for (const neighbor of neighbors(current)) {
      if (distance.has(neighbor)) continue;
      distance.set(neighbor, steps + 1);
      queue.push(neighbor);
    }
  }

  return distance;
}

const puzzles = [];
for (let startIndex = 0; startIndex < endpoints.length; startIndex += 1) {
  const startWord = endpoints[startIndex];
  const distance = distancesFrom(startWord, 6);
  for (let targetIndex = startIndex + 1; targetIndex < endpoints.length; targetIndex += 1) {
    const targetWord = endpoints[targetIndex];
    const steps = distance.get(targetWord);
    if (steps === undefined || steps < 3 || steps > 6) continue;
    // Endpoints should name clearly different words, not just different ladders.
    if (hammingDistance(startWord, targetWord) < 3) continue;
    // Each unordered pair is available in both directions for more variety.
    for (const [from, to] of [[startWord, targetWord], [targetWord, startWord]]) {
      puzzles.push({
        id: `wortleiter-${from}-${to}`,
        version,
        startWord: from,
        targetWord: to,
        wordLength: WORD_LENGTH,
        optimalSteps: steps,
        difficulty: steps <= 3 ? "easy" : steps <= 5 ? "medium" : "hard",
      });
    }
  }
}
if (puzzles.length < 20) throw new Error(`Only generated ${puzzles.length} Wortleiter pairs.`);

await mkdir(generatedDir, { recursive: true });
await writeFile(path.join(generatedDir, "puzzles.ts"),
  `// Generated by scripts/generate-wortleiter-puzzles.mjs. Do not edit by hand.\nimport type { WortleiterPuzzle } from "../types";\n\nexport const generatedWortleiterPuzzles = ${JSON.stringify(puzzles, null, 2)} as const satisfies readonly WortleiterPuzzle[];\n`);
console.log(`Generated ${puzzles.length} directed pairs from ${endpoints.length} endpoints over ${accepted.length} accepted words.`);
