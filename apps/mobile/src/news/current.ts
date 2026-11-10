export type NewsConfig = {
  id: string;
  title: string;
  summary: string;
  body: string;
  bullets: readonly string[];
};

// Replace this announcement with a new ID when there is relevant news.
export const currentNews: NewsConfig | null = {
  id: "personal-bests-2026-11",
  title: "Persönliche Bestleistungen",
  summary: "Knack deinen Rekord bei Worttreffer und Anagramm.",
  body: "Verbessere deine Bestleistung und entdecke deinen Rekord direkt nach der Runde.",
  bullets: ["Vergleiche Runden mit derselben Wortlänge.", "Für Bestleistungen zählen reguläre Siege ohne Hinweis.", "Bei Tageskniffen zählt nur der erste Versuch."],
};
