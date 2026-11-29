export type NewsConfig = {
  id: string;
  title: string;
  summary: string;
  body: string;
  bullets: readonly string[];
};

// Replace this announcement with a new ID when there is relevant news.
export const currentNews: NewsConfig | null = {
  id: "nature-background-videos-2026-11",
  title: "Neue Hintergrundvideos verfügbar",
  summary: "Bewegte Naturmotive bringen Ruhe in deine Spielrunden.",
  body: "In den Einstellungen kannst du zwischen Naturvideos, klassischen Videos und einem Hintergrund ohne Video wählen.",
  bullets: [],
};
