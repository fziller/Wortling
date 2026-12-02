export type NewsConfig = {
  id: string;
  title: string;
  summary: string;
  body: string;
  bullets: readonly string[];
};

// Replace this announcement with a new ID when there is relevant news.
export const currentNews: NewsConfig | null = {
  id: "wortsuche-kreuzwort-release-2026-12",
  title: "Zwei neue Spiele",
  summary: "Wortsuche und Mini-Kreuzwort sind da.",
  body: "Finde versteckte Wörter im Buchstabengitter oder löse Hinweise im Mini-Kreuzwort.",
  bullets: ["Wortsuche: Markiere Wörter in alle Richtungen.", "Mini-Kreuzwort: Fülle das Gitter und prüfe jedes Wort."],
};
