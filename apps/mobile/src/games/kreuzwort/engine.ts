export type CrosswordWord = { word: string; clue: string; row: number; col: number; vertical: boolean };
export type CrosswordPuzzle = { id: string; version: number; rows: number; cols: number; words: readonly CrosswordWord[] };
export type CrosswordCells = Record<string, string>;

export function wordCells(word: CrosswordWord): string[] {
  return Array.from(word.word, (_, index) => `${word.row + (word.vertical ? index : 0)},${word.col + (word.vertical ? 0 : index)}`);
}

export function solved(puzzle: CrosswordPuzzle, cells: CrosswordCells): boolean {
  return puzzle.words.every((word) => wordCells(word).every((key, index) => cells[key] === word.word[index]));
}

export function lockedCells(puzzle: CrosswordPuzzle, cells: CrosswordCells, checkedWords: readonly number[]): Set<string> {
  const locked = new Set<string>();
  for (const index of checkedWords) {
    const word = puzzle.words[index];
    if (!word) continue;
    const keys = wordCells(word);
    if (keys.every((key, position) => cells[key] === word.word[position])) {
      keys.forEach((key) => locked.add(key));
    }
  }
  return locked;
}

export function writeCell(cells: CrosswordCells, key: string, value: string): CrosswordCells {
  return { ...cells, [key]: value.toLocaleUpperCase("de-DE") };
}
