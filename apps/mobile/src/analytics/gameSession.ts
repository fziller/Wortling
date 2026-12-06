export type AnalyticsGameSession = {
  id: string;
  gameId: string;
  dateKey: string;
  difficulty?: string;
  active: boolean;
  endedBy?: "completed" | "abandoned" | "background";
  attempts: number;
  foundWordCount: number;
};

let session: AnalyticsGameSession | null = null;
const progress = new Map<string, { attempts: number; foundWordCount: number }>();

function uuid(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  // shortcut: non-cryptographic fallback for runtimes without randomUUID; replace when secure UUID is universally available.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const value = Math.floor(Math.random() * 16);
    return (char === "x" ? value : (value & 3) | 8).toString(16);
  });
}

export function startAnalyticsSession(gameId: string, dateKey: string, difficulty?: string): AnalyticsGameSession {
  session = { id: uuid(), gameId, dateKey, difficulty, active: true, attempts: 0, foundWordCount: 0, ...progress.get(gameId) };
  return session;
}

export function getAnalyticsSession(gameId: string): AnalyticsGameSession | null {
  return session?.gameId === gameId ? session : null;
}

export function clearInactiveAnalyticsSession(gameId: string): void {
  if (session?.gameId === gameId && !session.active) session = null;
  progress.delete(gameId);
}

export function updateAnalyticsProgress(gameId: string, attempts: number, foundWordCount: number): void {
  progress.set(gameId, { attempts, foundWordCount });
  const current = getAnalyticsSession(gameId);
  if (!current?.active) return;
  current.attempts = attempts;
  current.foundWordCount = foundWordCount;
}
