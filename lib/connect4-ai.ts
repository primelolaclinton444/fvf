/** The computer player for Connect 4 practice. Always plays as 2. */
import { COLS, landingCell, ROWS } from '@/lib/connect4';

export type Level = 'easy' | 'medium' | 'hard';

/** Moves to look ahead. Easy also plays a random move more than half the time. */
const DEPTH: Record<Level, number> = { easy: 2, medium: 2, hard: 5 };
const EASY_RANDOM = 0.6;
const ORDER = [3, 2, 4, 1, 5, 0, 6];   // centre first, which makes the search quicker
const WIN = 10_000;

const LINES: number[][] = [];
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    if (r + 3 * dr < ROWS && c + 3 * dc < COLS && c + 3 * dc >= 0) {
      LINES.push([0, 1, 2, 3].map(k => (r + k * dr) * COLS + c + k * dc));
    }
  }
}

/** Good for the computer when positive: counts lines each side could still complete. */
function score(board: number[]): number {
  let total = 0;
  for (const line of LINES) {
    let mine = 0, theirs = 0;
    for (const i of line) { if (board[i] === 2) mine++; else if (board[i] === 1) theirs++; }
    if (!theirs) total += mine * mine;
    if (!mine) total -= theirs * theirs;
  }
  return total;
}

const won = (board: number[], player: number) => LINES.some(line => line.every(i => board[i] === player));

/** Best score the computer can reach with `player` to move (minimax with alpha-beta). */
function search(board: number[], player: 1 | 2, depth: number, low: number, high: number): number {
  if (won(board, 3 - player)) return player === 2 ? -WIN - depth : WIN + depth;   // sooner counts for more
  const open = ORDER.filter(c => landingCell(board, c) >= 0);
  if (!open.length) return 0;
  if (!depth) return score(board);
  let best = player === 2 ? -Infinity : Infinity;
  for (const col of open) {
    const cell = landingCell(board, col);
    board[cell] = player;
    const value = search(board, player === 2 ? 1 : 2, depth - 1, low, high);
    board[cell] = 0;
    if (player === 2) { best = Math.max(best, value); low = Math.max(low, value); }
    else { best = Math.min(best, value); high = Math.min(high, value); }
    if (low >= high) break;
  }
  return best;
}

export function computerMove(board: number[], level: Level, random: () => number = Math.random): number {
  const open = ORDER.filter(c => landingCell(board, c) >= 0);
  const any = (cols: number[]) => cols[Math.floor(random() * cols.length)];
  if (level === 'easy' && random() < EASY_RANDOM) return any(open);

  const copy = [...board];
  let best = -Infinity;
  let cols: number[] = [];
  for (const col of open) {
    const cell = landingCell(copy, col);
    copy[cell] = 2;
    // Starting just below the best so far keeps equal moves, so games vary.
    const value = search(copy, 1, DEPTH[level] - 1, best - 1, Infinity);
    copy[cell] = 0;
    if (value > best) { best = value; cols = [col]; }
    else if (value === best) cols.push(col);
  }
  return any(cols);
}
