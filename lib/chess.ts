/**
 * Chess rules for the screens and for practice. In a coin match the database
 * checks every move itself (0011_chess.sql holds the same rules).
 * Squares run a1, b1 … h1, a2 … h8. Capitals are white, '.' is empty.
 */
export type Position = {
  board: string;
  /** Who can still castle: some of 'KQkq'. */
  castling: string;
  /** The square a pawn can be captured on in passing. */
  ep: number | null;
  white: boolean;
};
export type Move = { from: number; to: number; promotion?: Promotion };
export type Promotion = 'q' | 'r' | 'b' | 'n';
export type ChessEnd = 'CHECKMATE' | 'STALEMATE' | 'TOO_FEW_PIECES' | 'REPETITION' | 'FIFTY_MOVES' | 'RESIGNED' | 'AGREED';

export const START: Position = {
  board: 'RNBQKBNRPPPPPPPP................................pppppppprnbqkbnr', castling: 'KQkq', ep: null, white: true,
};
const SQUARES = Array.from({ length: 64 }, (_, i) => i);
const PIECES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export const isWhite = (piece: string) => piece !== '.' && piece < 'a';
const isMine = (piece: string, white: boolean) => piece !== '.' && isWhite(piece) === white;
export const squareName = (sq: number) => 'abcdefgh'[sq % 8] + (Math.floor(sq / 8) + 1);
export const pieceName = (piece: string) =>
  piece === '.' ? 'empty' : `${isWhite(piece) ? 'white' : 'black'} ${PIECES[piece.toLowerCase()]}`;

/** Whether the piece on `from` attacks `to`, ignoring whose piece is there. */
function attacks(board: string, from: number, to: number): boolean {
  if (from === to) return false;
  const piece = board[from];
  const dx = (to & 7) - (from & 7);
  const dy = (to >> 3) - (from >> 3);
  const ax = Math.abs(dx), ay = Math.abs(dy);
  switch (piece) {
    case '.': return false;
    case 'P': return dy === 1 && ax === 1;
    case 'p': return dy === -1 && ax === 1;
    case 'N': case 'n': return ax * ay === 2;
    case 'K': case 'k': return Math.max(ax, ay) === 1;
    case 'B': case 'b': if (ax !== ay) return false; break;
    case 'R': case 'r': if (dx && dy) return false; break;
    default: if (ax !== ay && dx && dy) return false;
  }
  const step = Math.sign(dx) + 8 * Math.sign(dy);
  for (let sq = from + step; sq !== to; sq += step) if (board[sq] !== '.') return false;
  return true;
}

function attacked(board: string, sq: number, byWhite: boolean): boolean {
  for (let i = 0; i < 64; i++) if (isMine(board[i], byWhite) && attacks(board, i, sq)) return true;
  return false;
}

export const kingSquare = (board: string, white: boolean) => board.indexOf(white ? 'K' : 'k');
export const inCheck = (board: string, white: boolean) => attacked(board, kingSquare(board, white), !white);

/** The board after a move, including castling, capturing in passing and promotion. */
export function applyMove(board: string, { from, to, promotion = 'q' }: Move): string {
  const b = board.split('');
  const piece = b[from];
  const kind = piece.toLowerCase();
  b[from] = '.';
  if (kind === 'k' && Math.abs(to - from) === 2) {   // the rook jumps over
    const rook = to > from ? from + 3 : from - 4;
    b[(from + to) / 2] = b[rook];
    b[rook] = '.';
  } else if (kind === 'p' && (from & 7) !== (to & 7) && b[to] === '.') {
    b[(from & 56) + (to & 7)] = '.';
  }
  b[to] = isPromotion(board, from, to) ? (isWhite(piece) ? promotion.toUpperCase() : promotion) : piece;
  return b.join('');
}

export const isPromotion = (board: string, from: number, to: number) =>
  board[from].toLowerCase() === 'p' && (to < 8 || to > 55);

export function isLegal({ board, castling, ep, white }: Position, from: number, to: number): boolean {
  const piece = board[from];
  const target = board[to];
  if (!isMine(piece, white) || isMine(target, white)) return false;
  const kind = piece.toLowerCase();
  const ahead = white ? 8 : -8;
  let ok: boolean;
  if (kind === 'p' && (from & 7) === (to & 7)) {
    ok = target === '.' && (to === from + ahead
      || (to === from + 2 * ahead && from >> 3 === (white ? 1 : 6) && board[from + ahead] === '.'));
  } else if (kind === 'p') {
    ok = (target !== '.' || to === ep) && attacks(board, from, to);
  } else if (kind === 'k' && from === (white ? 4 : 60) && Math.abs(to - from) === 2) {
    const right = to > from ? 'k' : 'q';
    ok = castling.includes(white ? right.toUpperCase() : right)
      && (to > from ? board.slice(from + 1, from + 3) === '..' : board.slice(from - 3, from) === '...')
      && !attacked(board, from, !white) && !attacked(board, (from + to) / 2, !white);
  } else {
    ok = attacks(board, from, to);
  }
  return ok && !inCheck(applyMove(board, { from, to }), white);
}

/** Where the piece on `from` may go. */
export const targetsFrom = (pos: Position, from: number) => SQUARES.filter(to => isLegal(pos, from, to));

export const legalMoves = (pos: Position): Move[] =>
  SQUARES.filter(from => isMine(pos.board[from], pos.white))
    .flatMap(from => targetsFrom(pos, from).map(to => ({ from, to })));

export const legalCaptures = (pos: Position): Move[] => {
  const targets = SQUARES.filter(to => isMine(pos.board[to], !pos.white));
  return SQUARES.filter(from => isMine(pos.board[from], pos.white))
    .flatMap(from => targets.filter(to => isLegal(pos, from, to)).map(to => ({ from, to })));
};

/** The position after a legal move, with the other side to play. */
export function play(pos: Position, move: Move): Position {
  const { from, to } = move;
  const board = applyMove(pos.board, move);
  const touched = (sq: number) => from === sq || to === sq;
  const lost = (from === 4 ? 'KQ' : '') + (from === 60 ? 'kq' : '')
    + (touched(7) ? 'K' : '') + (touched(0) ? 'Q' : '') + (touched(63) ? 'k' : '') + (touched(56) ? 'q' : '');
  const next: Position = {
    board, ep: null, white: !pos.white,
    castling: pos.castling.split('').filter(c => !lost.includes(c)).join(''),
  };
  // Only remembered when the other side can really capture in passing.
  if (pos.board[from].toLowerCase() === 'p' && Math.abs(to - from) === 16) {
    const ep = (from + to) / 2;
    const enemy = next.white ? 'P' : 'p';
    if ([to - 1, to + 1].some(sq => board[sq] === enemy && isLegal({ ...next, ep }, sq, ep))) next.ep = ep;
  }
  return next;
}

/**
 * Where the piece on `from` could go next turn, whatever your friend does. It
 * ignores pieces in the way, since they may move or be captured.
 */
export function premoveTargets({ board, castling }: Position, from: number): number[] {
  const piece = board[from];
  const kind = piece.toLowerCase();
  const white = isWhite(piece);
  const alone = '.'.repeat(from) + piece + '.'.repeat(63 - from);
  const ahead = white ? 8 : -8;
  const extra = kind === 'p' ? [from + ahead, ...(from >> 3 === (white ? 1 : 6) ? [from + 2 * ahead] : [])]
    : kind === 'k' ? (['k', 'q'] as const).filter(r => castling.includes(white ? r.toUpperCase() : r)).map(r => from + (r === 'k' ? 2 : -2))
    : [];
  return SQUARES.filter(to => attacks(alone, from, to) || extra.includes(to));
}

/** Neither side has enough left to checkmate. */
function tooFewPieces(board: string): boolean {
  const left = SQUARES.filter(i => !'.kK'.includes(board[i]));
  if (left.length === 1 && board[left[0]].toLowerCase() === 'n') return true;
  return left.every(i => board[i].toLowerCase() === 'b')
    && new Set(left.map(i => ((i >> 3) + (i & 7)) % 2)).size <= 1;
}

/** A game played on this device: every position so far, and half-moves since a capture or pawn move. */
export type Game = { positions: Position[]; quiet: number; last: Move | null };
export const NEW_GAME: Game = { positions: [START], quiet: 0, last: null };
export const current = (game: Game) => game.positions[game.positions.length - 1];

export function advance(game: Game, move: Move): Game {
  const pos = current(game);
  const quiet = pos.board[move.from].toLowerCase() !== 'p' && pos.board[move.to] === '.';
  return { positions: [...game.positions, play(pos, move)], quiet: quiet ? game.quiet + 1 : 0, last: move };
}

/** Why the game is over, or null while it is still going. */
export function gameEnd(game: Game): ChessEnd | null {
  const pos = current(game);
  if (!legalMoves(pos).length) return inCheck(pos.board, pos.white) ? 'CHECKMATE' : 'STALEMATE';
  if (tooFewPieces(pos.board)) return 'TOO_FEW_PIECES';
  const same = game.positions.filter(p =>
    p.board === pos.board && p.white === pos.white && p.castling === pos.castling && p.ep === pos.ep);
  if (same.length >= 3) return 'REPETITION';
  return game.quiet >= 100 ? 'FIFTY_MOVES' : null;
}

/** Plain words for a drawn game. */
export const DRAWS: Partial<Record<ChessEnd, string>> = {
  AGREED: 'You both agreed to a draw.',
  STALEMATE: 'Stalemate: the player to move had no legal move and was not in check.',
  TOO_FEW_PIECES: 'Neither side had enough pieces left to checkmate.',
  REPETITION: 'The same position came up three times.',
  FIFTY_MOVES: 'Fifty moves each went by with no capture and no pawn move.',
};
