"""Export clue pairs from the pinned raetsel-zum-ausdrucken.de SQLite snapshot."""
import json
import sqlite3
import sys
from pathlib import Path

root = Path(__file__).resolve().parent
if len(sys.argv) != 2:
    raise SystemExit("Usage: python3 scripts/import-crossword-synonyms.py /path/to/2610.sqlite")

with sqlite3.connect(f"file:{Path(sys.argv[1]).resolve()}?mode=ro", uri=True) as db:
    rows = db.execute("""
        SELECT w.grid, c.surface
        FROM clue AS pair
        JOIN word AS w ON w.id = pair.word_id
        JOIN word AS c ON c.id = pair.clue_id
        JOIN cw_word AS playable ON playable.word_id = w.id
        WHERE w.len_u BETWEEN 4 AND 7 AND w.score >= 350 AND c.score >= 300
          AND length(c.surface) BETWEEN 3 AND 40
        ORDER BY w.grid, c.score DESC, c.surface
    """)
    entries = {}
    for word, clue in rows:
        word = word.upper()
        clue = clue.strip()
        if word.casefold() in clue.casefold():
            continue
        clues = entries.setdefault(word, [])
        if clue not in clues:
            clues.append(clue)

output = root / "data" / "crossword-synonyms-2610.json"
output.write_text(json.dumps([{"word": word, "clues": clues} for word, clues in entries.items()], ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"Exported {len(entries)} entries to {output}")
