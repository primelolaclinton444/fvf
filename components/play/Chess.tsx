'use client';
import { useEffect, useState } from 'react';
import { ChessBoard } from '@/components/play/ChessBoard';
import { ErrorNote } from '@/components/ui/Screen';
import { declineDraw, offerDraw, playChess, resignChess } from '@/services/challenge.service';
import { inCheck, isLegal, play, type Move } from '@/lib/chess';
import { clockTime, speedOf, speedRule } from '@/lib/chess-speed';
import { chessDrawReturn, potFor } from '@/lib/fees';
import { coins } from '@/lib/format';
import type { ChessView, MatchView } from '@/types/challenge';

/** The free start of each turn on a whole-game clock. Keep in step with chess_turn_ends in the database. */
const FREE_MS = 300;

export function Chess({ match, chess, serverNow, sync }: {
  match: MatchView; chess: ChessView; serverNow: number; sync: () => Promise<void>;
}) {
  /** Your move shows the moment you make it, before the server confirms it. */
  const [pending, setPending] = useState<{ turn: number; move: Move; left: number } | null>(null);
  /** The move to play as soon as turn `turn` comes round, if it is still allowed. */
  const [premove, setPremove] = useState<{ turn: number; move: Move } | null>(null);
  const [asking, setAsking] = useState<'resign' | 'draw' | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const friend = match.friendName ?? 'Your friend';
  const white = chess.iAmWhite ?? true;
  const whole = !!match.clockSeconds;
  const speed = speedOf(match);
  const timeLeft = (match.turnDeadlineAt ?? serverNow) - serverNow;
  /** The most the running clock can show: the free time and the coin toss are not on it. */
  const full = whole ? (match.turnNumber % 2 === 1 ? chess.whiteMs : chess.blackMs) ?? 0 : (match.moveSeconds ?? 30) * 1000;
  const left = Math.max(0, Math.min(full, timeLeft));

  const turn = match.turnNumber;
  const sent = pending?.turn === turn ? pending : null;
  const confirmed = { ...chess, white: turn % 2 === 1 };
  const position = sent ? play(confirmed, sent.move) : confirmed;
  const myTurn = !!match.myTurn && !sent;
  const outOfTime = timeLeft <= 0;
  const nextTurn = turn + (sent ? 2 : 1);
  const waiting = !myTurn && premove && premove.turn >= turn ? premove.move : null;

  const move = async (m: Move) => {
    setErr('');
    setPending({ turn, move: m, left });
    try { await playChess(match.code, m); }
    catch (e) { setPending(null); setPremove(null); setErr((e as Error).message); }
    await sync();
  };

  useEffect(() => {
    if (!myTurn || premove?.turn !== turn) return;
    setPremove(null);
    if (!outOfTime && isLegal(confirmed, premove.move.from, premove.move.to)) void move(premove.move);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTurn, turn, premove]);

  if (turn === 1 && timeLeft > full + FREE_MS && !sent) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center" aria-live="assertive">
        <h1 className="title">{white ? 'You are white, so you go first' : `You are black. ${friend} goes first`}</h1>
        <p className="text-xl font-bold">{match.isRematch ? 'You swap colours each rematch.' : 'Picked by a coin toss.'}</p>
        {speed && <p className="text-lg">{speedRule(speed)}</p>}
      </div>
    );
  }

  const act = async (job: (code: string) => Promise<void>) => {
    setErr(''); setBusy(true);
    try { await job(match.code); } catch (e) { setErr((e as Error).message); }
    await sync();
    setBusy(false); setAsking(null);
  };

  const show = (ms: number | null) => ms === null ? null : whole ? clockTime(ms) : String(Math.ceil(ms / 1000));
  const [mineMs, theirsMs] = white ? [chess.whiteMs, chess.blackMs] : [chess.blackMs, chess.whiteMs];
  const low = left <= (whole ? 10_000 : 3000);
  const check = inCheck(position.board, position.white);
  const back = coins(chessDrawReturn(match.stake));
  return (
    <>
      <div className="grid grid-cols-2 gap-2.5">
        <Clock name="You" colour={white ? 'White' : 'Black'} active={myTurn} low={low}
          time={show(myTurn ? left : whole ? sent?.left ?? mineMs : null)} />
        <Clock name={friend} colour={white ? 'Black' : 'White'} active={!myTurn} low={!sent && low}
          time={show(!match.myTurn ? left : whole ? theirsMs : null)} />
      </div>
      <h1 className="text-2xl font-black" aria-live="polite">
        {outOfTime ? 'Time is up' : myTurn ? (check ? 'Check! Protect your king' : 'Your turn') : `${friend}'s turn${check ? ', in check' : ''}`}
      </h1>
      <ChessBoard position={position} facing={white} last={sent ? [sent.move.from, sent.move.to] : chess.last}
        onMove={myTurn && !outOfTime ? m => void move(m) : undefined}
        onPremove={!myTurn && !outOfTime ? m => setPremove(m && { turn: nextTurn, move: m }) : undefined} premove={waiting} />
      <ErrorNote>{err}</ErrorNote>
      <p className="min-h-[45px] text-[15px] font-semibold">
        {waiting ? 'Next move ready. It plays by itself if it is still allowed. Tap the board to cancel it.'
          : myTurn ? `Playing for ${coins(potFor(match.stake).prize)}. If your clock hits zero, you lose.`
          : 'You can line up your next move while you wait.'}
      </p>
      {/* Below the board, so an offer never moves it under someone's finger. */}
      {chess.drawOffer === 'theirs' ? (
        <div role="alert" className="panel flex flex-col gap-3">
          <p className="font-bold">{friend} offers a draw. You would each get {back} back, after the 10% fee.</p>
          <div className="grid grid-cols-2 gap-2.5">
            <button className="btn" disabled={busy} onClick={() => act(offerDraw)}>Accept draw</button>
            <button className="btn-plain border-2 border-ink" disabled={busy} onClick={() => act(declineDraw)}>Play on</button>
          </div>
        </div>
      ) : asking ? (
        <div className="panel flex flex-col gap-3">
          <p className="font-bold">
            {asking === 'resign' ? `Resign? ${friend} wins the pot.` : `Offer a draw? If ${friend} agrees, you each get ${back} back, after the 10% fee.`}
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button className="btn" disabled={busy} onClick={() => act(asking === 'resign' ? resignChess : offerDraw)}>{asking === 'resign' ? 'Yes, resign' : 'Yes, offer'}</button>
            <button className="btn-plain border-2 border-ink" disabled={busy} onClick={() => setAsking(null)}>Keep playing</button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          <button className="btn-plain" disabled={!chess.canOfferDraw} onClick={() => setAsking('draw')}>{chess.drawOffer === 'mine' ? 'Draw offered' : 'Offer draw'}</button>
          <button className="btn-plain" onClick={() => setAsking('resign')}>Resign</button>
        </div>
      )}
    </>
  );
}

function Clock({ name, colour, time, active, low }: { name: string; colour: string; time: string | null; active: boolean; low: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-2 rounded-xl p-3 ${!active ? 'bg-card' : low ? 'bg-[#7A1420] text-white' : 'bg-ink text-ground'}`}>
      <span className="min-w-0"><span className="block truncate font-extrabold">{name}</span><span className="block text-sm">{colour}</span></span>
      {time !== null && <span className="text-[28px] font-black leading-none tabular-nums" aria-label={`${time} left`}>{time}</span>}
    </div>
  );
}
