'use client';
import { useEffect, useRef, useState } from 'react';
import { AfterPractice } from '@/components/practice/AfterPractice';
import { Countdown, isWanted, NumberBoard, tapsToFinish } from '@/components/play/NumberBoard';
import { runTime } from '@/lib/format';
import { gameByType } from '@/lib/games';
import { readBest, saveBest, shuffledBoard } from '@/lib/practice';
import type { GameType } from '@/types/challenge';

type Board = { grid: number[]; targets: number[] | null };

export function PracticeRun({ type, invite }: { type: GameType; invite: string | null }) {
  const [board, setBoard] = useState<Board | null>(null);
  const [taps, setTaps] = useState<number[]>([]);
  const [ms, setMs] = useState(0);
  const [doneMs, setDoneMs] = useState<number | null>(null);
  /** The best time before this run. */
  const [best, setBest] = useState<number | null>(null);
  const startedAt = useRef(0);

  useEffect(() => { setBest(readBest(type)); }, [type]);

  useEffect(() => {
    if (!board || doneMs !== null) return;
    const t = setInterval(() => setMs(performance.now() - startedAt.current), 50);
    return () => clearInterval(t);
  }, [board, doneMs]);

  const begin = () => {
    startedAt.current = performance.now();
    setBoard({ grid: shuffledBoard(), targets: type === 'SCOUT' ? shuffledBoard().slice(0, 5) : null });
  };

  const tap = (n: number) => {
    if (!board || doneMs !== null || !isWanted(type, board.targets, taps, n)) return;
    const all = [...taps, n];
    setTaps(all);
    if (all.length < tapsToFinish(type)) return;
    const time = Math.round(performance.now() - startedAt.current);
    setDoneMs(time);
    if (best === null || time < best) saveBest(type, time);
  };

  const again = () => {
    setBest(readBest(type) ?? best);
    setBoard(null); setTaps([]); setMs(0); setDoneMs(null);
  };

  if (!board) return <Countdown onZero={begin} />;

  if (doneMs !== null) {
    return (
      <>
        <p className="text-lg font-bold">{gameByType(type).name}</p>
        <h1 className="title text-[56px] tabular-nums">{runTime(doneMs)}</h1>
        <p className="text-lg">
          {best === null ? 'That is your first time to beat.'
            : doneMs < best ? `New best! You beat your old time of ${runTime(best)}.`
            : `Your best is still ${runTime(best)}.`}
        </p>
        <AfterPractice type={type} invite={invite} onAgain={again} />
      </>
    );
  }

  return (
    <>
      <NumberBoard type={type} grid={board.grid} targets={board.targets} taps={taps} ms={ms} onTap={tap} />
      <p className="text-[15px] font-semibold">{best === null ? 'Your first run sets your best time.' : `Your best: ${runTime(best)}`}</p>
    </>
  );
}
