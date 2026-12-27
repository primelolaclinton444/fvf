/**
 * Display helpers only. The database checks every move and decides the winner.
 * Cells run left to right from the bottom row: 1 = creator, 2 = opponent.
 */
export const COLS = 7;
export const ROWS = 6;

/** The cell a disc dropped in `col` lands in, or -1 if the column is full. */
export function landingCell(board: number[], col: number): number {
  for (let r = 0; r < ROWS; r++) if (!board[r * COLS + col]) return r * COLS + col;
  return -1;
}

/** The top disc in a column, or -1 if it is empty. */
export function topCell(board: number[], col: number): number {
  for (let r = ROWS - 1; r >= 0; r--) if (board[r * COLS + col]) return r * COLS + col;
  return -1;
}

export function winningCells(board: number[]): number[] {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const player = board[r * COLS + c];
      if (!player) continue;
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        if (r + 3 * dr >= ROWS || c + 3 * dc >= COLS || c + 3 * dc < 0) continue;
        const line = [0, 1, 2, 3].map(k => (r + k * dr) * COLS + c + k * dc);
        if (line.every(i => board[i] === player)) return line;
      }
    }
  }
  return [];
}
