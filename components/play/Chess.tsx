'use client';
import { useState } from 'react';
import { ChessBoard } from '@/components/play/ChessBoard';
import { ErrorNote } from '@/components/ui/Screen';
import { playChess, resignChess } from '@/services/challenge.service';
import { inCheck, play, type Move } from '@/lib/chess';
import { potFor } from '@/lib/fees';
import { coins } from '@/lib/format';
import type { ChessView, MatchView } from '@/types/challenge';

export function Chess({ match, chess, serverNow, sync }: {
  match: MatchView; chess: ChessView; serverNow: number; sync: () => Promise<void>;
}) {
  /** Your move shows the moment you make it, before the server confirms it. */
  const [pending, setPending] = useState<{ turn: number; move: Move } | null>(null);
  const [resigning, setResigning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const friend = match.friendName ?? 'Your friend';
  const white = chess.iAmWhite ?? true;
  const limit = match.moveSeconds ?? 30;
  const left = (match.turnDeadlineAt ?? serverNow) - serverNow;

  const sent = pending?.turn === match.turnNumber ? pending.move : null;
  const confirmed = { ...chess, white: match.turnNumber % 2 === 1 };
  const position = sent ? play(confirmed, sent) : confirmed;
  const myTurn = !!match.myTurn && !sent;
  const outOfTime = left <= 0;

  if (match.turnNumber === 1 && left > limit * 1000 && !sent) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center" aria-live="assertive">
        <h1 className="title">{white ? 'You are white, so you go first' : `You are black. ${friend} goes first`}</h1>
        <p className="text-xl font-bold">{match.isRematch ? 'You swap colours each rematch.' : 'Picked by a coin toss.'}</p>
        <p className="text-lg">{limit} seconds for each move.</p>
      </div>
    );
  }

  const move = async (m: Move) => {
    setErr('');
    setPending({ turn: match.turnNumber, move: m });
    try { await playChess(match.code, m); }
    catch (e) { setPending(null); setErr((e as Error).message); }
    await sync();
  };

  const resign = async () => {
    setErr(''); setBusy(true);
    try { await resignChess(match.code); } catch (e) { setErr((e as Error).message); }
    await sync();
    setBusy(false);
  };

  const seconds = Math.min(limit, Math.max(0, Math.ceil(left / 1000)));
  const check = inCheck(position.board, position.white);
  return (
    <>
      <div className="grid grid-cols-2 gap-2.5">
        <Clock name="You" colour={white ? 'White' : 'Black'} seconds={myTurn ? seconds : null} />
        <Clock name={friend} colour={white ? 'Black' : 'White'} seconds={match.myTurn ? null : seconds} />
      </div>
      <h1 className="text-2xl font-black" aria-live="polite">
        {outOfTime ? 'Time is up' : myTurn ? (check ? 'Check! Protect your king' : 'Your turn') : `${friend}'s turn${check ? ', in check' : ''}`}
      </h1>
      <ChessBoard position={position} facing={white} last={sent ? [sent.from, sent.to] : chess.last} onMove={myTurn && !outOfTime ? move : undefined} />
      <ErrorNote>{err}</ErrorNote>
      <p className="text-[15px] font-semibold">Playing for {coins(potFor(match.stake).prize)}. If your clock hits zero, you lose.</p>
      {resigning ? (
        <div className="grid grid-cols-2 gap-2.5">
          <button className="btn" disabled={busy} onClick={resign}>Yes, resign</button>
          <button className="btn-plain border-2 border-ink" disabled={busy} onClick={() => setResigning(false)}>Keep playing</button>
        </div>
      ) : <button className="btn-plain" onClick={() => setResigning(true)}>Resign</button>}
    </>
  );
}

function Clock({ name, colour, seconds }: { name: string; colour: string; seconds: number | null }) {
  const active = seconds !== null;
  return (
    <div className={`flex items-center justify-between gap-2 rounded-xl p-3 ${!active ? 'bg-card' : seconds <= 3 ? 'bg-[#7A1420] text-white' : 'bg-ink text-ground'}`}>
      <span className="min-w-0"><span className="block truncate font-extrabold">{name}</span><span className="block text-sm">{colour}</span></span>
      {active && <span className="text-[32px] font-black leading-none tabular-nums" aria-label={`${seconds} seconds left`}>{seconds}</span>}
    </div>
  );
}
