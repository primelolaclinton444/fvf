'use client';
import { useEffect, useState } from 'react';
import { AfterPractice } from '@/components/practice/AfterPractice';
import { Board, Seat } from '@/components/play/Connect4';
import { landingCell, winningCells } from '@/lib/connect4';
import { computerMove, type Level } from '@/lib/connect4-ai';

export type Rival = Level | 'friend';

export const RIVALS: [rival: Rival, name: string, desc: string][] = [
  ['easy', 'Easy', 'The computer makes mistakes.'],
  ['medium', 'Medium', 'Blocks you and takes its chances.'],
  ['hard', 'Hard', 'Thinks several moves ahead.'],
  ['friend', 'A friend, on this phone', 'Pass the phone back and forth.'],
];

const EMPTY: number[] = Array(42).fill(0);

export function PracticeConnect4({ invite }: { invite: string | null }) {
  const [rival, setRival] = useState<Rival | null>(null);
  const [board, setBoard] = useState(EMPTY);
  const [last, setLast] = useState(-1);
  /** Who starts swaps every game. */
  const [first, setFirst] = useState<1 | 2>(1);

  const discs = board.filter(Boolean).length;
  const turn = (discs % 2 === 0 ? first : 3 - first) as 1 | 2;
  const line = winningCells(board);
  const over = line.length > 0 || discs === board.length;
  const computerTurn = rival !== null && rival !== 'friend' && turn === 2 && !over;

  const place = (col: number) => {
    const cell = landingCell(board, col);
    if (over || cell < 0) return;
    setBoard(board.map((v, i) => (i === cell ? turn : v)));
    setLast(cell);
  };

  useEffect(() => {
    if (!computerTurn) return;
    const t = setTimeout(() => place(computerMove(board, rival as Level)), 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [computerTurn, board, rival]);

  const newGame = (starter: 1 | 2) => { setBoard(EMPTY); setLast(-1); setFirst(starter); };

  if (!rival) {
    return (
      <>
        <h1 className="title">Who do you want to play?</h1>
        {RIVALS.map(([id, name, desc]) => (
          <button key={id} onClick={() => { newGame(1); setRival(id); }} className="panel p-[18px] text-left">
            <span className="block text-[19px] font-extrabold">{name}</span>
            <span className="block text-quiet">{desc}</span>
          </button>
        ))}
      </>
    );
  }

  const friend = rival === 'friend';
  const names = friend ? ['Player 1', 'Player 2'] : ['You', 'Computer'];
  const winner = line.length ? board[line[0]] : 0;
  const title = winner ? (winner === 1 && !friend ? 'You won' : `${names[winner - 1]} won`)
    : over ? 'Draw'
    : friend ? `${names[turn - 1]}, drop a disc`
    : turn === 1 ? 'Your turn, drop a disc' : 'The computer is thinking';

  return (
    <>
      <div className="grid grid-cols-2 gap-2.5">
        <Seat name={names[0]} disc="bg-you" active={!over && turn === 1} note={winner === 1 ? 'Winner' : over ? 'Finished' : turn === 1 ? 'Playing now' : 'Waiting'} />
        <Seat name={names[1]} disc="bg-them" active={!over && turn === 2} note={winner === 2 ? 'Winner' : over ? 'Finished' : turn === 2 ? 'Playing now' : 'Waiting'} />
      </div>
      <h1 className={over ? 'title' : 'text-2xl font-black'} aria-live="polite">{title}</h1>
      <Board board={board} me={1} last={last} onDrop={over || computerTurn ? undefined : place} />
      {over ? (
        <AfterPractice type="CONNECT4" invite={invite} onAgain={() => newGame(first === 1 ? 2 : 1)}>
          <button className="btn-plain" onClick={() => setRival(null)}>Change opponent</button>
        </AfterPractice>
      ) : <p className="text-[15px] font-semibold">Nothing is at stake and there is no clock, so take your time.</p>}
    </>
  );
}
