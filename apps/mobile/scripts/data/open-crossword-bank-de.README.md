# Open Crossword Bank snapshot

The adjacent JSON is an automatically filtered snapshot of the German clue data from
[open-crossword-bank 1.0.2](https://www.npmjs.com/package/open-crossword-bank/v/1.0.2).
The project identifies its word and clue data as CC0-1.0. Clues were written with AI
assistance; their accuracy has not been independently verified.

To refresh the snapshot, extract that exact npm package and run
`node scripts/import-open-crossword-bank.mjs /path/to/package`, then run
`yarn kreuzwort:generate`. The importer selects frequency tiers 1–2 and definition
clues of difficulty 1–3 for words with three to seven supported letters. The snapshot
and generated puzzles are committed so ordinary content generation stays offline.
