export type NewsConfig = {
  id: string;
  title: string;
  summary: string;
  body: string;
  bullets: readonly string[];
};

// Replace this announcement with a new ID when there is relevant news.
export const currentNews: NewsConfig | null = {
  id: "mini-kreuzwort-2026-11",
  title: "Neu: Mini-Kreuzwort",
  summary: "Löse kurze Kreuzworträtsel direkt in Wortkniff.",
  body: "Finde die Wörter zu den Hinweisen und fülle das Gitter.",
  bullets: ["Die Wörter helfen sich an ihren Kreuzungen.", "Nutze bei Bedarf einen Hinweis.", "Deine Runden zählen in deiner Statistik."],
};
