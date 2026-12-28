/** The computer player for chess practice. */
import type { Level } from '@/lib/connect4-ai';
import { inCheck, legalCaptures, legalMoves, play, type Move, type Position } from '@/lib/chess';

/** Moves to look ahead. Easy also plays a random move half the time. */
const DEPTH: Record<Level, number> = { easy: 1, medium: 2, hard: 3 };
const EASY_RANDOM = 0.5;
const MATE = 100_000;
const VALUE: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

/** Pieces are worth a little more near the centre, and pawns more as they advance. */
function worth(piece: string, sq: number): number {
  const file = sq & 7;
  const rank = piece < 'a' ? sq >> 3 : 7 - (sq >> 3);
  const centre = 7 - Math.abs(file - 3.5) - Math.abs(rank - 3.5);
  switch (piece.toLowerCase()) {
    case 'p': return VALUE.p + rank * 5 + (file > 1 && file < 6 ? centre * 3 : 0);
    case 'n': return VALUE.n + centre * 8;
    case 'b': return VALUE.b + centre * 4;
    case 'k': return -centre * 6;
    default: return VALUE[piece.toLowerCase()] + centre;
  }
}

/** Good for the side to move when positive. */
function score({ board, white }: Position): number {
  let total = 0;
  for (let sq = 0; sq < 64; sq++) {
    const piece = board[sq];
    if (piece !== '.') total += (piece < 'a') === white ? worth(piece, sq) : -worth(piece, sq);
  }
  return total;
}

const captured = (pos: Position, m: Move) => VALUE[pos.board[m.to].toLowerCase()] ?? 0;
/** Big captures by small pieces first, which makes the search quicker. */
const sorted = (pos: Position, moves: Move[]) => moves
  .map(m => ({ m, gain: captured(pos, m) && captured(pos, m) * 10 - VALUE[pos.board[m.from].toLowerCase()] }))
  .sort((a, b) => b.gain - a.gain).map(x => x.m);

/** Best score the side to move can reach (negamax with alpha-beta). */
function search(pos: Position, depth: number, low: number, high: number): number {
  if (depth <= 0 && !inCheck(pos.board, pos.white)) {
    // Finish any trade on the board before judging it.
    let best = score(pos);
    if (best >= high || depth <= -3) return best;
    for (const m of sorted(pos, legalCaptures(pos))) {
      best = Math.max(best, -search(play(pos, m), depth - 1, -high, -Math.max(low, best)));
      if (best >= high) break;
    }
    return best;
  }
  const moves = legalMoves(pos);
  if (!moves.length) return inCheck(pos.board, pos.white) ? -MATE - depth : 0;   // sooner counts for more
  if (depth <= -3) return score(pos);
  let best = -Infinity;
  for (const m of sorted(pos, moves)) {
    best = Math.max(best, -search(play(pos, m), depth - 1, -high, -Math.max(low, best)));
    if (best >= high) break;
  }
  return best;
}

export function chessMove(pos: Position, level: Level, random: () => number = Math.random): Move {
  const moves = legalMoves(pos);
  const any = (list: Move[]) => list[Math.floor(random() * list.length)];
  if (level === 'easy' && random() < EASY_RANDOM) return any(moves);

  let best = -Infinity;
  let picks: Move[] = [];
  for (const m of sorted(pos, moves)) {
    // Starting just below the best so far keeps equal moves, so games vary.
    const value = -search(play(pos, m), DEPTH[level] - 1, -Infinity, -(best - 1));
    if (value > best) { best = value; picks = [m]; }
    else if (value === best) picks.push(m);
  }
  return any(picks);
}
