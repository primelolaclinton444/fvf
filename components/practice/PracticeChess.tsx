'use client';
import { useEffect, useState } from 'react';
import { ChessBoard } from '@/components/play/ChessBoard';
import { AfterPractice } from '@/components/practice/AfterPractice';
import { RIVALS, type Rival } from '@/components/practice/PracticeConnect4';
import { chessMove } from '@/lib/chess-ai';
import { advance, current, DRAWS, gameEnd, inCheck, NEW_GAME, type Move } from '@/lib/chess';

export function PracticeChess({ invite }: { invite: string | null }) {
  const [rival, setRival] = useState<Rival | null>(null);
  const [game, setGame] = useState(NEW_GAME);
  /** You swap colours every game. */
  const [youAreWhite, setYouAreWhite] = useState(true);

  const pos = current(game);
  const end = gameEnd(game);
  const friend = rival === 'friend';
  const computerTurn = rival !== null && !friend && !end && pos.white !== youAreWhite;

  useEffect(() => {
    if (!computerTurn) return;
    const t = setTimeout(() => setGame(g => advance(g, chessMove(current(g), rival as Exclude<Rival, 'friend'>))), 600);
    return () => clearTimeout(t);
  }, [computerTurn, game, rival]);

  const newGame = (white: boolean) => { setGame(NEW_GAME); setYouAreWhite(white); };

  if (!rival) {
    return (
      <>
        <h1 className="title">Who do you want to play?</h1>
        {RIVALS.map(([id, name, desc]) => (
          <button key={id} onClick={() => { newGame(true); setRival(id); }} className="panel p-[18px] text-left">
            <span className="block text-[19px] font-extrabold">{name}</span>
            <span className="block text-quiet">{desc}</span>
          </button>
        ))}
      </>
    );
  }

  const check = inCheck(pos.board, pos.white);
  const side = pos.white ? 'White' : 'Black';
  const title = end === 'CHECKMATE'
    ? (friend ? `${pos.white ? 'Black' : 'White'} won` : pos.white === youAreWhite ? 'The computer won' : 'You won')
    : end ? 'Draw'
    : friend ? `${side} to move${check ? ', in check' : ''}`
    : computerTurn ? 'The computer is thinking'
    : check ? 'Check! Protect your king' : 'Your turn';

  return (
    <>
      <p className="font-bold">{friend ? 'Two players, one phone' : `You are ${youAreWhite ? 'white' : 'black'}`}</p>
      <h1 className={end ? 'title' : 'text-2xl font-black'} aria-live="polite">{title}</h1>
      {end && <p className="text-lg">{end === 'CHECKMATE' ? 'Checkmate.' : DRAWS[end]}</p>}
      <ChessBoard position={pos} facing={friend || youAreWhite} last={game.last && [game.last.from, game.last.to]}
        onMove={end || computerTurn ? undefined : (m: Move) => setGame(advance(game, m))} />
      {end ? (
        <AfterPractice type="CHESS" invite={invite} onAgain={() => newGame(friend || !youAreWhite)}>
          <button className="btn-plain" onClick={() => setRival(null)}>Change opponent</button>
        </AfterPractice>
      ) : (
        <>
          <p className="text-[15px] font-semibold">Nothing is at stake and there is no clock, so take your time.</p>
          <button className="btn-plain" onClick={() => setRival(null)}>Stop this game</button>
        </>
      )}
    </>
  );
}
