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
      { example: "Zwischen APFEL und ZEBRA liegt BIRNE." },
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
      { example: "Bei EBBE sind die erste und letzte Form gleich, ebenso die beiden mittleren." },
      "Grün: richtige Stelle. Gelb: im Wort, aber an einer anderen Stelle. Grau: kein Treffer."
    ]
  },
  worttreffer: {
    title: "So geht Worttreffer",
    paragraphs: [
      "Errate das Wort in den angezeigten Versuchen.",
      "Grün: richtige Stelle.\nGelb: im Wort, aber an einer anderen Stelle.\nGrau: kein Treffer.",
      "Bei mehrfachen Buchstaben kann ein Buchstabe grau sein, obwohl er an anderer Stelle im Wort vorkommt."
    ]
  },
  wortschmelze: {
    title: "So geht Wortschmelze",
    paragraphs: [
      "Verbinde zwei Wörter mit je fünf Buchstaben. Die letzten zwei Buchstaben des ersten Worts sind die ersten zwei des zweiten.",
      { example: "WALZE + ZEBRA = WALZEBRA" },
      "Du hast sechs Versuche. Grün: richtige Stelle. Gelb: an einer anderen Stelle. Grau: kein Treffer."
    ]
  },
  wortkasten: {
    title: "So geht Wortkasten",
    paragraphs: [
      "Bilde Wörter mit mindestens vier Buchstaben und nutze alle zwölf Buchstaben am Rand.",
      "Zwei aufeinanderfolgende Buchstaben dürfen nicht von derselben Kante stammen.",
      "Jedes neue Wort beginnt mit dem letzten Buchstaben des vorherigen.",
      { example: "Nach HAUS beginnt das nächste Wort mit S." },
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
      "Grün: richtige Stelle.\nGelb: im Wort, aber an einer anderen Stelle.\nRot: kein Treffer.",
      { example: "Lösung KATZE, Versuch RATEN: 2 grün, 1 gelb und 2 rot." },
      "Die Zahlen verraten nicht, welche Buchstaben gemeint sind. Tippe Buchstaben an, um eigene Markierungen zu setzen."
    ]
  }
} as const;
