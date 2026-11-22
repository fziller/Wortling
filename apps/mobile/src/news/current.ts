export type NewsConfig = {
  id: string;
  title: string;
  summary: string;
  body: string;
  bullets: readonly string[];
};

// Replace this announcement with a new ID when there is relevant news.
export const currentNews: NewsConfig | null = {
  id: "kreuzwort-wortsuche-2026-11",
  title: "Neu: Zwei Spiele",
  summary: "Entdecke Mini-Kreuzwort und Wortsuche.",
  body: "Löse Hinweise im Mini-Kreuzwort oder suche versteckte Wörter im Buchstabengitter.",
  bullets: ["Mini-Kreuzwort: Fülle das Gitter mithilfe der Hinweise.", "Wortsuche: Finde und markiere alle versteckten Wörter.", "Deine Runden zählen in deiner Statistik."],
};
