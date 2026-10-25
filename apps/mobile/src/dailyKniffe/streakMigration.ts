import AsyncStorage from "@react-native-async-storage/async-storage";

import { getBerlinDateKey } from "@/daily/date";
import type { StreakSummary } from "@/stats/engine/streaks";
import { getAllSessions } from "@/stats/repository";
import { summarizeWinDays } from "@/stats/engine/winDays";

const KEY = "wortkniff:daily-kniffe-streak-migration:v1";
let migrationPromise: Promise<DailyStreakMigration> | null = null;

export type DailyStreakMigration = {
  current: number;
  longest: number;
  migratedDateKey: string;
};

/**
 * Captures the old Tageskniff streak exactly once. The previous implementation
 * only knew game/date pairs, so this is intentionally a migration baseline,
 * not fabricated raw game-session data.
 */
export async function migrateLegacyDailyStreak(todayKey = getBerlinDateKey()): Promise<DailyStreakMigration> {
  if (!migrationPromise) migrationPromise = persistLegacyDailyStreak(todayKey);
  try {
    return await migrationPromise;
  } catch (error) {
    migrationPromise = null;
    throw error;
  }
}

async function persistLegacyDailyStreak(todayKey: string): Promise<DailyStreakMigration> {
  const existing = await loadDailyStreakMigration();
  if (existing) return existing;

  const sessions = await getAllSessions();
  const idsForDate = (dateKey: string) => legacyGameIdsForDate(dateKey);
  const legacy = summarizeWinDays(sessions, todayKey, idsForDate);
  const value: DailyStreakMigration = {
    current: legacy.current,
    longest: legacy.longest,
    migratedDateKey: todayKey,
  };
  await AsyncStorage.setItem(KEY, JSON.stringify(value));
  return value;
}

export async function loadDailyStreakMigration(): Promise<DailyStreakMigration | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<DailyStreakMigration>;
    if (typeof value.current !== "number" || typeof value.longest !== "number" || typeof value.migratedDateKey !== "string") return null;
    return { current: value.current, longest: value.longest, migratedDateKey: value.migratedDateKey };
  } catch {
    return null;
  }
}

/** Applies the one-day carry-over rule to the new exact-puzzle streak. */
export function applyDailyStreakMigration(
  current: StreakSummary & { todayIsWinDay: boolean },
  migration: DailyStreakMigration | null,
  todayKey = getBerlinDateKey(),
): StreakSummary & { todayIsWinDay: boolean } {
  if (!migration) return current;
  if (current.current > 0) {
    return {
      ...current,
      current: migration.current + current.current,
      longest: Math.max(migration.longest, migration.current + current.longest),
    };
  }
  if (migration.migratedDateKey === todayKey) {
    return { ...current, current: migration.current, longest: Math.max(current.longest, migration.longest) };
  }
  return { ...current, longest: Math.max(current.longest, migration.longest) };
}

function legacyGameIdsForDate(dateKey: string): readonly string[] {
  const eligible = ["anagramm", "between", "galgenwort", "formwort", "worttreffer", "wortschmelze", "wabenwort", "silbenmix", "wortleiter", "wortcode"];
  let seed = hashSeed(`${dateKey}:daily-kniffe:1`);
  const shuffled = [...eligible];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    seed += 0x6D2B79F5;
    let next = seed;
    next = Math.imul(next ^ (next >>> 15), next | 1);
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
    const pick = Math.floor((((next ^ (next >>> 14)) >>> 0) / 4294967296) * (index + 1));
    [shuffled[index], shuffled[pick]] = [shuffled[pick], shuffled[index]];
  }
  return shuffled.slice(0, 3);
}

function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
