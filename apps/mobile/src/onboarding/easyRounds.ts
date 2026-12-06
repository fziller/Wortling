import AsyncStorage from "@react-native-async-storage/async-storage";

type EasyRounds = string[];

const KEY = "wortkniff:easy-rounds:v1";
let pending: Promise<void> = Promise.resolve();

export async function initializeEasyRounds(): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    if (keys.includes(KEY) || keys.some((key) => key.startsWith("wortkniff:progress:"))) return;
    await AsyncStorage.setItem(KEY, JSON.stringify([]));
  } catch {}
}

async function load(): Promise<EasyRounds | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (Array.isArray(value) && value.every((item) => typeof item === "string")) return value;
    if (Array.isArray(value.worttreffer) && Array.isArray(value.wortcode)) {
      return [...value.worttreffer.map((id: string) => `worttreffer:${id}`), ...value.wortcode.map((id: string) => `wortcode:${id}`)];
    }
    return null;
  } catch {
    return null;
  }
}

export async function useEasyRound(_game?: string): Promise<boolean> {
  await pending;
  const rounds = await load();
  return rounds !== null && rounds.length < 5;
}

export function recordEasyRoundStart(game: string, puzzleId: string, scope: "free" | "daily" | "daily_archive" = "free"): void {
  if (scope !== "free") return;
  pending = pending.then(async () => {
    const rounds = await load();
    const roundId = `${game}:${puzzleId}`;
    if (!rounds || rounds.includes(roundId) || rounds.length >= 5) return;
    rounds.push(roundId);
    await AsyncStorage.setItem(KEY, JSON.stringify(rounds));
  }).catch(() => {});
}
