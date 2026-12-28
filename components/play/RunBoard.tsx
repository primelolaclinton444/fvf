'use client';
import { useEffect, useRef, useState } from 'react';
import type { BoardProps } from '@/components/play/board';
import { HanoiBoard } from '@/components/play/HanoiBoard';
import { LinkBoard } from '@/components/play/LinkBoard';
import { MathBoard } from '@/components/play/MathBoard';
import { NumberBoard } from '@/components/play/NumberBoard';
import { SliderBoard } from '@/components/play/SliderBoard';
import { SudokuBoard } from '@/components/play/SudokuBoard';
import type { Run } from '@/components/play/useRun';
import { runTime } from '@/lib/format';
import { isHanoi, isMath, isSlider } from '@/lib/runs';
import type { GameType } from '@/types/challenge';

/** 3, 2, 1, then calls `onZero` once. */
export function Countdown({ onZero }: { onZero: () => void }) {
  const [count, setCount] = useState(3);
  const done = useRef(onZero);
  done.current = onZero;

  useEffect(() => {
    if (count === 0) { done.current(); return; }
    const t = setTimeout(() => setCount(count - 1), 800);
    return () => clearTimeout(t);
  }, [count]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center" aria-live="assertive">
      <div className="text-[180px] font-black leading-none" style={{ fontStretch: '120%' }}>{count || 'Go'}</div>
      <p className="text-xl font-bold">The board appears on zero.</p>
    </div>
  );
}

/** Ticks by itself, so the board is not redrawn for every tenth of a second. */
function Clock({ run }: { run: Run }) {
  const { elapsed, doneMs, penaltyMs } = run;
  const [ms, setMs] = useState(elapsed);
  useEffect(() => {
    if (doneMs !== null) return;
    const t = setInterval(() => setMs(elapsed()), 50);
    return () => clearInterval(t);
  }, [elapsed, doneMs]);
  return (
    <div className="text-right">
      <div className="text-sm font-semibold">Time{penaltyMs > 0 && `, with ${penaltyMs / 1000}s added`}</div>
      <div className="text-3xl font-extrabold tabular-nums">{runTime((doneMs ?? ms) + penaltyMs, 1)}</div>
    </div>
  );
}

export function RunBoard({ type, run, onProgress }: { type: GameType; run: Run; onProgress: (next: number[]) => void }) {
  const props: BoardProps = {
    type, ...run.puzzle!, progress: run.progress, done: run.doneMs !== null, onProgress, clock: <Clock run={run} />,
  };
  return isMath(type) ? <MathBoard {...props} />
    : type === 'SUDOKU' ? <SudokuBoard {...props} />
    : isSlider(type) ? <SliderBoard {...props} />
    : isHanoi(type) ? <HanoiBoard {...props} />
    : type === 'LINK' ? <LinkBoard {...props} />
    : <NumberBoard {...props} />;
}
