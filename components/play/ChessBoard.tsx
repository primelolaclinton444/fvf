'use client';
import { useEffect, useState } from 'react';
import { inCheck, isPromotion, isWhite, kingSquare, pieceName, premoveTargets, squareName, targetsFrom, type Move, type Position, type Promotion } from '@/lib/chess';

const BASE = 'M11 40v-4c0-2 2-3 4-3h15c2 0 4 1 4 3v4z';
/** Outlines in a 45 by 45 box, filled for each side. */
const SHAPES: Record<string, string[]> = {
  p: ['M15 34c0-6 4-8 5-14h5c1 6 5 8 5 14z', 'M22.5 7a6.5 6.5 0 1 1 0 13a6.5 6.5 0 1 1 0-13z', BASE],
  r: ['M15 34l2-17h11l2 17z', 'M12 7h5v3h3V7h5v3h3V7h5v7l-4 4H16l-4-4z', BASE],
  n: ['M14 34c0-8 8-10 8-15c-3 1-5 4-8 5c-3 1-5-1-5-3c0-3 5-6 6-10l1-6l5 4c9 0 13 7 13 14c0 5-2 7-2 11z', BASE],
  b: ['M16 34c1-3 3-4 3-7h7c0 3 2 4 3 7z', 'M22.5 8c5 4 8 8 8 12c0 4-3 7-8 7s-8-3-8-7c0-4 3-8 8-12z', 'M22.5 4a2.5 2.5 0 1 1 0 5a2.5 2.5 0 1 1 0-5z', BASE],
  q: ['M14 34L8 14l7 7l1-12l6.5 10L29 9l1 12l7-7l-6 20z', BASE],
  k: ['M15 34C8 28 8 17 16 17c4 0 6 3 6.5 5c.5-2 2.5-5 6.5-5c8 0 8 11 1 17z', 'M20.5 4h4v3.5H28v4h-3.5V18h-4v-6.5H17v-4h3.5z', BASE],
};

export function Piece({ piece, className = '' }: { piece: string; className?: string }) {
  const white = isWhite(piece);
  return (
    <svg viewBox="0 0 45 45" aria-hidden="true" className={className} strokeLinejoin="round" strokeWidth="2"
      fill={white ? '#FFFFFF' : '#14213D'} stroke={white ? '#14213D' : '#FFFFFF'}>
      {SHAPES[piece.toLowerCase()].map(d => <path key={d} d={d} />)}
    </svg>
  );
}

/** Tap a piece, then where it goes. `onMove` is left out when it is not your turn. */
export function ChessBoard({ position, facing, last, onMove, onPremove, premove }: {
  position: Position;
  /** Whether white sits at the bottom. */
  facing: boolean;
  last?: readonly [from: number, to: number] | null;
  onMove?: (move: Move) => void;
  /** Set while your friend is thinking, to line up your next move. null clears it. A pawn that promotes becomes a queen. */
  onPremove?: (move: Move | null) => void;
  premove?: Move | null;
}) {
  const { board, white } = position;
  const [picked, setPicked] = useState<number | null>(null);
  const [promoting, setPromoting] = useState<{ from: number; to: number } | null>(null);
  // A piece you picked early stays picked when your friend moves, unless they took it.
  const mine = onPremove ? !white : white;
  const canMove = (sq: number) => (!!onMove || !!onPremove) && board[sq] !== '.' && isWhite(board[sq]) === mine;
  useEffect(() => {
    setPicked(sq => (sq !== null && board[sq] !== '.' && isWhite(board[sq]) === facing ? sq : null));
    setPromoting(null);
  }, [board, facing]);

  const targets = picked === null || !canMove(picked) ? [] : onMove ? targetsFrom(position, picked) : premoveTargets(position, picked);
  const checked = inCheck(board, white) ? kingSquare(board, white) : -1;

  const tap = (sq: number) => {
    if (promoting) return;
    if (onPremove) {
      if (premove) onPremove(null);
      if (picked !== null && targets.includes(sq)) { onPremove({ from: picked, to: sq }); setPicked(null); }
      else setPicked(canMove(sq) && sq !== picked ? sq : null);
      return;
    }
    if (!onMove) return;
    if (picked !== null && targets.includes(sq)) {
      if (isPromotion(board, picked, sq)) setPromoting({ from: picked, to: sq });
      else { onMove({ from: picked, to: sq }); setPicked(null); }
    } else setPicked(canMove(sq) && sq !== picked ? sq : null);
  };

  return (
    <div className="relative">
      <div className="grid grid-cols-8 overflow-hidden rounded-xl border-4 border-navy">
        {Array.from({ length: 64 }, (_, i) => (facing ? i ^ 56 : i ^ 7)).map((sq, i) => {
          const dark = ((sq >> 3) + (sq & 7)) % 2 === 0;
          const target = targets.includes(sq);
          const colour = sq === checked ? 'bg-[#F0705F]' : sq === picked ? 'bg-you' : premove && (sq === premove.from || sq === premove.to) ? 'bg-[#C9A0E8]'
            : last?.includes(sq) ? (dark ? 'bg-[#6FAF9A]' : 'bg-[#BFE3D0]') : dark ? 'bg-[#8FA9CC]' : 'bg-[#F1F5FB]';
          return (
            <button key={sq} onClick={() => tap(sq)} disabled={!onMove && !onPremove} aria-pressed={sq === picked}
              aria-label={`${squareName(sq)}, ${pieceName(board[sq])}${target ? ', can move here' : premove?.to === sq ? ', next move goes here' : ''}`}
              className={`relative flex aspect-square items-center justify-center focus-visible:z-10 ${colour}`}>
              {i % 8 === 0 && <span aria-hidden="true" className="absolute left-0.5 top-0 text-[10px] font-bold leading-tight text-navy">{(sq >> 3) + 1}</span>}
              {i > 55 && <span aria-hidden="true" className="absolute bottom-0 right-0.5 text-[10px] font-bold leading-tight text-navy">{'abcdefgh'[sq & 7]}</span>}
              {board[sq] !== '.' && <Piece piece={board[sq]} className="relative h-[92%] w-[92%]" />}
              {target && <span aria-hidden="true" className={`absolute rounded-full ${board[sq] === '.' ? 'h-[32%] w-[32%] bg-navy/60' : 'inset-[3%] border-4 border-navy/70'}`} />}
            </button>
          );
        })}
      </div>
      {promoting && onMove && (
        <div role="group" aria-label="Choose a new piece" className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-xl bg-navy/80">
          <p className="text-lg font-extrabold text-white">Turn your pawn into</p>
          <div className="flex gap-2">
            {(['q', 'r', 'b', 'n'] as Promotion[]).map(p => (
              <button key={p} aria-label={pieceName(white ? p.toUpperCase() : p)} onClick={() => { onMove({ ...promoting, promotion: p }); setPromoting(null); setPicked(null); }}
                className="h-16 w-16 rounded-xl bg-[#8FA9CC] p-1"><Piece piece={white ? p.toUpperCase() : p} /></button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
