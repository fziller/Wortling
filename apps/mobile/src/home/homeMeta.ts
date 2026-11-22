import { tokens } from "@/design/tokens";

export const homeOrder = [
  "worttreffer",
  "between",
  "anagramm",
  "wortschmelze",
  "galgenwort",
  "wortcode",
  "formwort",
  "kreuzwort",
  "wortsuche",
  "wortkasten",
  "wabenwort",
  "silbenmix",
  "wortleiter",
] as const;

export const previewWords = {
  anagramm: ["M", "L", "E", "B", "U"],
  worttreffer: ["S", "P", "", "E", "L"],
  wortcode: ["S", "P", "I", "E", "L"],
  galgenwort: ["K", "", "", "F", "F"],
  wortleiterTop: ["M", "A", "U", "S"],
  wortleiterBottom: ["H", "A", "U", "S"],
  wortschmelzeTop: ["W", "A", "L", "Z", "E"],
  wortschmelzeBottom: ["Z", "E", "B", "R", "A"],
  wabenwort: ["A", "E", "M", "N", "R", "S", "T"],
  wortkasten: ["W", "O", "R", "T"],
  silbenmix: ["BA", "NA", "NE"],
} as const;

export const gameMeta = {
  wortsuche: {
    color: tokens.gameAccent.worttreffer,
    dot: tokens.gameAccent.worttreffer,
    description: "Finde Wörter im Buchstabengitter.",
    rotate: "-1deg",
    tape: "topLeft",
  },
  kreuzwort: {
    color: tokens.gameAccent.worttreffer,
    dot: tokens.gameAccent.worttreffer,
    description: "Löse Hinweise und kreuze Wörter.",
    rotate: "1deg",
    tape: "topRight",
  },
  anagramm: {
    color: tokens.gameAccent.worttreffer,
    dot: tokens.gameAccent.worttreffer,
    description: "Sortiere die Buchstaben.",
    rotate: "-1deg",
    tape: "topLeft",
  },
  wortcode: {
    color: tokens.gameAccent.wortcode,
    dot: tokens.gameAccent.wortcode,
    description: "Knacke das Wort mit Zahlenhinweisen.",
    rotate: "1deg",
    tape: "topRight",
  },
  galgenwort: {
    color: tokens.gameAccent.galgenwort,
    dot: tokens.gameAccent.galgenwort,
    description: "Errate die Buchstaben.",
    rotate: "-1deg",
    tape: "topLeft",
  },
  worttreffer: {
    color: tokens.gameAccent.worttreffer,
    dot: tokens.semantic.brandAccent,
    description: "Errate das Wort mithilfe der Farbhinweise.",
    rotate: "1deg",
    tape: "bottomRight",
  },
  wortschmelze: {
    color: tokens.gameAccent.wortschmelze,
    dot: tokens.gameAccent.wortschmelze,
    description: "Zwei Wörter, eine Schmelze.",
    rotate: "-1deg",
    tape: "topCenter",
  },
  between: {
    color: tokens.gameAccent.between,
    dot: tokens.gameAccent.between,
    description: "Grenze das Zielwort alphabetisch ein.",
    rotate: "-1deg",
    tape: "topCenter",
  },
  doppel: {
    color: tokens.gameAccent.doppel,
    dot: tokens.gameAccent.doppel,
    description: "Zwei Wörter, ein Sinn.",
    rotate: "1deg",
    tape: "bottomLeft",
  },
  formwort: {
    color: tokens.gameAccent.formwort,
    dot: tokens.gameAccent.formwort,
    description: "Nutze Formen und Farbhinweise.",
    rotate: "-1deg",
    tape: "topRight",
  },
  wortleiter: {
    color: tokens.gameAccent.wortleiter,
    dot: tokens.gameAccent.wortleiter,
    description: "Verwandle ein Wort Schritt für Schritt in ein anderes.",
    rotate: "1deg",
    tape: "bottomCenter",
  },
  wabenwort: {
    color: tokens.gameAccent.wabenwort,
    dot: tokens.gameAccent.wabenwort,
    description: "Sieben Buchstaben, viele Wörter.",
    rotate: "-1deg",
    tape: "topCenter",
  },
  wortkasten: {
    color: tokens.gameAccent.wortkasten,
    dot: tokens.gameAccent.wortkasten,
    description: "Baue eine Wortkette um den Kasten.",
    rotate: "1deg",
    tape: "bottomRight",
  },
  silbenmix: {
    color: tokens.gameAccent.silbenmix,
    dot: tokens.gameAccent.silbenmix,
    description: "Silben zu Wörtern mischen.",
    rotate: "1deg",
    tape: "bottomLeft",
  },
} as const;

export type HomeGameId = keyof typeof gameMeta;
