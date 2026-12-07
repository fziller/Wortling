export const gameHelp = {
  anagramm: {
    title: "So geht Anagramm",
    paragraphs: [
      "Ordne alle Buchstaben zu einem gültigen Wort. Tippe oder ziehe sie in die Lösungszeile.",
      "Du hast fünf Fehlversuche. Auch andere gültige Lösungen zählen.",
      { hint: "Der Hinweis-Button setzt einen Buchstaben an die richtige Stelle." }
    ]
  },
  between: {
    title: "So geht Dazwischen",
    paragraphs: [
      "Finde das Wort in alphabetischer Reihenfolge. Nach jedem Versuch siehst du, ob es davor oder danach steht.",
      { example: "Zwischen KARTE und KATZE liegt KASSE." },
      "Die Zahlen zeigen, wie viele Wörter zwischen dem Ziel und den Grenzen liegen. Der Buchstabenstreifen zeigt mögliche Buchstaben an der gewählten Stelle."
    ]
  },
  doppel: {
    title: "So geht Doppel",
    paragraphs: [
      "Finde das Wort, das mit beiden Seiten je ein neues Wort bildet.",
      { example: "KINDER + SPIEL + PLATZ ergibt Kinderspiel und Spielplatz." },
      { hint: "Der Hinweis-Button zeigt nacheinander Länge, Anfangsbuchstaben und Bedeutung." }
    ]
  },
  galgenwort: {
    title: "So geht Galgenwort",
    paragraphs: [
      "Errate das Wort Buchstabe für Buchstabe. Richtige Buchstaben werden überall im Wort aufgedeckt.",
      "Nach acht falschen Buchstaben ist die Runde verloren."
    ]
  },
  formwort: {
    title: "So geht Formwort",
    paragraphs: [
      "Errate das Wort. Gleiche Formen stehen für gleiche Buchstaben, verschiedene Formen für verschiedene.",
      { example: "Gleiche Buchstaben haben gleiche Formen.", shapes: ["◆", "◼", "◼", "▲", "▲"], letters: ["A", "L", "L", "E", "E"] },
      { legend: "tiles" }
    ]
  },
  worttreffer: {
    title: "So geht Worttreffer",
    paragraphs: [
      "Errate das Wort in den angezeigten Versuchen.",
      { legend: "tiles" },
      "Bei mehrfachen Buchstaben kann ein Buchstabe grau sein, obwohl er an anderer Stelle im Wort vorkommt."
    ]
  },
  wortschmelze: {
    title: "So geht Wortschmelze",
    paragraphs: [
      "Verbinde zwei Wörter mit je fünf Buchstaben. Die letzten zwei Buchstaben des ersten Worts sind die ersten zwei des zweiten.",
      { example: "WALZE + ZEBRA = WALZEBRA" },
      "Du hast sechs Versuche.",
      { legend: "tiles" }
    ]
  },
  wortkasten: {
    title: "So geht Wortkasten",
    paragraphs: [
      "Bilde Wörter mit mindestens vier Buchstaben und nutze alle zwölf Buchstaben am Rand.",
      "Zwei aufeinanderfolgende Buchstaben dürfen nicht von derselben Kante stammen.",
      "Jedes neue Wort beginnt mit dem letzten Buchstaben des vorherigen.",
      { example: "HAUS → SEIL: Das nächste Wort beginnt mit S, sofern die Kanten passen." },
      { hint: "Der Hinweis-Button fügt ein gültiges nächstes Wort ein." }
    ]
  },
  wabenwort: {
    title: "So geht Wabenwort",
    paragraphs: [
      "Finde Wörter mit mindestens vier Buchstaben. Der mittlere Buchstabe muss immer dabei sein; Buchstaben dürfen sich wiederholen.",
      "Finde genug Wörter für Gold, um die Runde abzuschließen.",
      { hint: "Der Hinweis-Button fügt ein noch nicht gefundenes Wort hinzu." }
    ]
  },
  silbenmix: {
    title: "So geht Silbenmix",
    paragraphs: [
      "Setze aus den Silben alle Wörter zusammen. Tippe oder ziehe die Silben in die Wortzeile und prüfe dein Wort.",
      "Richtige Wörter bleiben stehen; ihre Silben verschwinden aus dem Vorrat.",
      { hint: "Die Hinweis-Buttons markieren eine Startsilbe oder ein Silbenpaar oder decken ein Wort auf." }
    ]
  },
  wortleiter: {
    title: "So geht Wortleiter",
    paragraphs: [
      "Verwandle das Startwort in das Zielwort. Ändere pro Schritt genau einen Buchstaben; jedes neue Wort muss gültig sein.",
      { example: "HAUS → MAUS → MAIS" },
      "Ein Wort darf in derselben Leiter nur einmal vorkommen. Mit „Zurück“ nimmst du den letzten Schritt zurück."
    ]
  },
  wortcode: {
    title: "So geht Wortcode",
    paragraphs: [
      "Errate das Wort. Nach jedem Versuch zeigen Zahlen, wie viele Buchstaben passen.",
      { legend: "code" },
      { example: "Lösung: KATZE · Versuch: RATEN\nA und T stehen richtig, E steht woanders. R und N sind nicht enthalten. Ergebnis: 2 grün, 1 gelb, 2 rot." },
      "Die Zahlen verraten nicht, welche Buchstaben gemeint sind. Tippe Buchstaben an, um eigene Markierungen zu setzen."
    ]
  }
} as const;
