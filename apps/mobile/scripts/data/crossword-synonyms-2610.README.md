# Crossword synonym snapshot

`crossword-synonyms-2610.json` is generated from the 2610 SQLite snapshot published
at https://raetsel-zum-ausdrucken.de/daten/ (OpenThesaurus export 2026-10-04).
Sources: OpenThesaurus.de and its contributors, wordfreq by Robyn Speer, and
raetsel-zum-ausdrucken.de. The provider publishes these data under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

The export keeps all eligible synonyms for the source's crossword words with a
frequency score of at least 350 and clues with a score of at least 300, without
manually rewriting clues. To recreate it, download the 2610 SQLite snapshot, decompress
it, and run `python3 scripts/import-crossword-synonyms.py /path/to/2610.sqlite`.
The crossword generator further filters answers and clues using the app's
content-policy blocklist. These derived data and the
generation scripts are distributed alongside the source data.
