import AsyncStorage from "@react-native-async-storage/async-storage";

type EasyGame = "worttreffer" | "wortcode";
type EasyRounds = Record<EasyGame, string[]>;

const KEY = "wortkniff:easy-rounds:v1";
let pending: Promise<void> = Promise.resolve();

export async function initializeEasyRounds(): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    if (keys.includes(KEY) || keys.some((key) => key.startsWith("wortkniff:progress:"))) return;
    await AsyncStorage.setItem(KEY, JSON.stringify({ worttreffer: [], wortcode: [] }));
  } catch {}
}

async function load(): Promise<EasyRounds | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (!Array.isArray(value.worttreffer) || !Array.isArray(value.wortcode)) return null;
    return value as EasyRounds;
  } catch {
    return null;
  }
}

export async function useEasyRound(game: EasyGame): Promise<boolean> {
  await pending;
  const rounds = await load();
  return rounds !== null && rounds[game].length < 5;
}

export function recordEasyRoundStart(game: EasyGame, puzzleId: string): void {
  pending = pending.then(async () => {
    const rounds = await load();
    if (!rounds || rounds[game].includes(puzzleId) || rounds[game].length >= 5) return;
    rounds[game].push(puzzleId);
    await AsyncStorage.setItem(KEY, JSON.stringify(rounds));
  }).catch(() => {});
}
