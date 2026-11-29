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
  title: "Neue Hintergründe",
  summary: "🌿 Neue Naturhintergründe für deine Spielrunden.",
  body: "🌿 Neue Naturvideos begleiten deine Spielrunden. In den Einstellungen kannst du auch die bisherigen Videos oder einen Hintergrund ohne Video wählen.",
  bullets: [],
};
