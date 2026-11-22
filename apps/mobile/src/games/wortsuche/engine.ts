export type SearchWord = { word: string; row: number; col: number; dr: number; dc: number };
export type SearchPuzzle = { id: string; version: number; grid: readonly string[]; words: readonly SearchWord[] };
export type Cell = { row: number; col: number };

export function wordCells(word: SearchWord): Cell[] {
  return Array.from({ length: word.word.length }, (_, i) => ({ row: word.row + i * word.dr, col: word.col + i * word.dc }));
}

export function findWord(puzzle: SearchPuzzle, start: Cell, end: Cell): number {
  return puzzle.words.findIndex((word) => {
    const last = { row: word.row + word.dr * (word.word.length - 1), col: word.col + word.dc * (word.word.length - 1) };
    return (start.row === word.row && start.col === word.col && end.row === last.row && end.col === last.col)
      || (end.row === word.row && end.col === word.col && start.row === last.row && start.col === last.col);
  });
}
