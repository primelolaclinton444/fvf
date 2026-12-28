'use client';
import { useState } from 'react';
import { ErrorNote } from '@/components/ui/Screen';
import { playConnect4 } from '@/services/challenge.service';
import { COLS, landingCell, ROWS, topCell, winningCells } from '@/lib/connect4';
import { potFor } from '@/lib/fees';
import { coins } from '@/lib/format';
import type { MatchView } from '@/types/challenge';

const TURN_MS = 30_000;

export function Connect4({ match, serverNow, sync }: { match: MatchView; serverNow: number; sync: () => Promise<void> }) {
  /** Your disc shows the moment you tap, before the server confirms it. */
  const [pending, setPending] = useState<{ turn: number; col: number } | null>(null);
  const [err, setErr] = useState('');
  const friend = match.friendName ?? 'Your friend';
  const me = match.isCreator ? 1 : 2;
  const left = (match.turnDeadlineAt ?? serverNow) - serverNow;

  const shown = [...(match.board ?? [])];
  const waiting = pending?.turn === match.turnNumber;
  if (waiting) shown[landingCell(shown, pending.col)] = me;
  const myTurn = !!match.myTurn && !waiting;

  if (match.turnNumber === 1 && left > TURN_MS && !waiting) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center" aria-live="assertive">
        <h1 className="title">{match.myTurn ? 'You go first' : `${friend} goes first`}</h1>
        <p className="text-xl font-bold">{match.isRematch ? 'You swap who starts each rematch.' : 'Picked by a coin toss.'}</p>
      </div>
    );
  }

  const drop = async (col: number) => {
    if (!myTurn || landingCell(shown, col) < 0) return;
    setErr('');
    setPending({ turn: match.turnNumber, col });
    try { await playConnect4(match.code, col); }
    catch (e) { setPending(null); setErr((e as Error).message); }
    await sync();
  };

  const clock = `${Math.min(TURN_MS / 1000, Math.max(0, Math.ceil(left / 1000)))}s left`;
  return (
    <>
      <div className="grid grid-cols-2 gap-2.5">
        <Seat name="You" disc="bg-you" active={myTurn} note={myTurn ? clock : 'Waiting'} />
        <Seat name={friend} disc="bg-them" active={!myTurn} note={!match.myTurn ? clock : waiting ? 'Up next' : 'Waiting'} />
      </div>
      <h1 className="text-2xl font-black" aria-live="polite">{myTurn ? 'Your turn, drop a disc' : `${friend}'s turn`}</h1>
      <Board board={shown} me={me} last={waiting ? topCell(shown, pending.col) : match.lastCol === null ? -1 : topCell(shown, match.lastCol)} onDrop={myTurn ? drop : undefined} />
      <ErrorNote>{err}</ErrorNote>
      <p className="text-[15px] font-semibold">Playing for {coins(potFor(match.stake).prize)}. If your clock hits zero, you lose.</p>
    </>
  );
}

export function Seat({ name, disc, active, note }: { name: string; disc: string; active: boolean; note: string }) {
  return (
    <div className={`flex items-center gap-2.5 rounded-xl p-3 ${active ? 'bg-ink text-ground' : 'bg-card'}`}>
      <span aria-hidden="true" className={`h-6 w-6 shrink-0 rounded-full border-[3px] border-navy ${disc}`} />
      <span className="min-w-0"><span className="block truncate font-extrabold">{name}</span><span className="block text-sm tabular-nums">{note}</span></span>
    </div>
  );
}

export function Board({ board, me, last = -1, onDrop }: { board: number[]; me: 1 | 2; last?: number; onDrop?: (col: number) => void }) {
  const win = winningCells(board);
  return (
    <div className="grid grid-cols-7 gap-1 rounded-2xl bg-[#2B4C9B] p-2">
      {Array.from({ length: COLS }, (_, col) => (
        <button key={col} disabled={!onDrop} onClick={() => onDrop?.(col)} aria-label={`Drop in column ${col + 1}`} className="flex flex-col gap-[5px]">
          {Array.from({ length: ROWS }, (_, i) => (ROWS - 1 - i) * COLS + col).map(cell => (
            <span key={cell} className={`aspect-square w-full rounded-full border-navy ${
              !board[cell] ? 'bg-[#16285A]' : board[cell] === me ? 'bg-you' : 'bg-them'} ${
              win.includes(cell) ? 'border-[5px]' : cell === last ? 'border-[3px]' : ''}`} />
          ))}
        </button>
      ))}
    </div>
  );
}
