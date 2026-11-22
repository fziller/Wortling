import type { GameDefinition } from "./types";

export const games = [
  {
    id: "anagramm",
    title: "Anagramm",
    shortDescription: "Ordne die Buchstaben zu einem Wort.",
    route: "/games/anagramm",
    estimatedMinutes: 2,
    badge: "4-8 Buchstaben",
    dailyKniffEligible: true
  },
  {
    id: "between",
    title: "Dazwischen",
    shortDescription: "Grenze ein deutsches Wort alphabetisch ein.",
    route: "/games/between",
    estimatedMinutes: 3,
    badge: "5 Buchstaben",
    dailyKniffEligible: true
  },
  {
    id: "doppel",
    title: "Doppel",
    shortDescription: "Finde das Wort zwischen zwei zusammengesetzten Wörtern.",
    route: "/games/doppel",
    estimatedMinutes: 2,
    badge: "Komposita",
    dailyKniffEligible: false
  },
  {
    id: "galgenwort",
    title: "Galgenwort",
    shortDescription: "Errate das Wort, bevor du zu viele Fehler machst.",
    route: "/games/galgenwort",
    estimatedMinutes: 2,
    badge: "Buchstaben",
    dailyKniffEligible: true
  },
  {
    id: "formwort",
    title: "Formwort",
    shortDescription: "Nutze Formen und Farbhinweise, um das Wort zu knacken.",
    route: "/games/formwort",
    estimatedMinutes: 3,
    badge: "Formen",
    dailyKniffEligible: true
  },
  {
    id: "worttreffer",
    title: "Worttreffer",
    shortDescription: "Errate das Wort mithilfe der Farbhinweise.",
    route: "/games/worttreffer",
    estimatedMinutes: 3,
    badge: "4-7 Buchstaben",
    dailyKniffEligible: true
  },
  {
    id: "wortschmelze",
    title: "Wortschmelze",
    shortDescription: "Finde zwei Wörter, die sich überlappen.",
    route: "/games/wortschmelze",
    estimatedMinutes: 3,
    badge: "5+5 Wörter",
    dailyKniffEligible: true
  },
  {
    id: "wabenwort",
    title: "Wabenwort",
    shortDescription: "Finde Wörter aus sieben Buchstaben und erreiche Gold.",
    route: "/games/wabenwort",
    estimatedMinutes: 3,
    badge: "7 Buchstaben",
    dailyKniffEligible: true
  },
  {
    id: "kreuzwort",
    title: "Mini-Kreuzwort",
    shortDescription: "Löse Hinweise und fülle das Kreuzworträtsel.",
    route: "/games/kreuzwort",
    estimatedMinutes: 3,
    badge: "Kreuzworträtsel",
    dailyKniffEligible: false
  },
  {
    id: "wortsuche",
    title: "Wortsuche",
    shortDescription: "Finde versteckte Wörter im Buchstabengitter.",
    route: "/games/wortsuche",
    estimatedMinutes: 3,
    badge: "Suchsel",
    dailyKniffEligible: false
  },
  {
    id: "wortkasten",
    title: "Wortkasten",
    shortDescription: "Bilde eine Wortkette und nutze alle zwölf Buchstaben.",
    route: "/games/wortkasten",
    estimatedMinutes: 3,
    badge: "12 Buchstaben",
    dailyKniffEligible: false
  },
  {
    id: "silbenmix",
    title: "Silbenmix",
    shortDescription: "Setze gemischte Silben zu mehreren Wörtern zusammen.",
    route: "/games/silbenmix",
    estimatedMinutes: 3,
    badge: "2-4 Wörter",
    dailyKniffEligible: true
  },
  {
    id: "wortleiter",
    title: "Wortleiter",
    shortDescription: "Verwandle ein Wort Schritt für Schritt ins Zielwort.",
    route: "/games/wortleiter",
    estimatedMinutes: 4,
    badge: "4 Buchstaben",
    dailyKniffEligible: false
  },
  {
    id: "wortcode",
    title: "Wortcode",
    shortDescription: "Finde das Wort mithilfe von Zahlenhinweisen.",
    route: "/games/wortcode",
    estimatedMinutes: 3,
    badge: "5-7 Buchstaben",
    dailyKniffEligible: true
  }
] as const satisfies readonly GameDefinition[];

export const gameRegistry = Object.fromEntries(games.map((game) => [game.id, game]));
