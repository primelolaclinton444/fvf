'use client';
import { useEffect, useRef, useState } from 'react';
import type { GameType } from '@/types/challenge';

/** Whether `n` is the right number to tap now. */
export const isWanted = (type: GameType, targets: number[] | null, taps: number[], n: number) =>
  type === 'SCOUT' ? !!targets?.includes(n) && !taps.includes(n)
  : n === (type === 'UP' ? taps.length + 1 : 25 - taps.length);

export const tapsToFinish = (type: GameType) => (type === 'SCOUT' ? 5 : 25);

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

/** The clock, the targets and the 25 tiles. */
export function NumberBoard({ type, grid, targets, taps, ms, onTap }: {
  type: GameType; grid: number[]; targets: number[] | null; taps: number[]; ms: number; onTap: (n: number) => void;
}) {
  const scout = type === 'SCOUT';
  const finished = taps.length === tapsToFinish(type);
  return (
    <>
      <div className="flex items-end justify-between">
        <div>
          <div className="text-sm font-semibold">{scout ? 'Found' : 'Tap next'}</div>
          <div className="text-[44px] font-black leading-[1.1]">
            {scout ? `${taps.length} of 5` : finished ? 'Done' : type === 'UP' ? taps.length + 1 : 25 - taps.length}
          </div>
        </div>
        <div className="text-right">
          <div className="text-sm font-semibold">Time</div>
          <div className="text-3xl font-extrabold tabular-nums">{(ms / 1000).toFixed(1)}s</div>
        </div>
      </div>
      {scout && (
        <div className="grid grid-cols-5 gap-2">
          {targets!.map(n => (
            <span key={n} className={`rounded-lg py-2 text-center text-xl font-extrabold text-navy ${taps.includes(n) ? 'bg-you line-through' : 'bg-white'}`}>{n}</span>
          ))}
        </div>
      )}
      <div className="grid select-none grid-cols-5 gap-2">
        {grid.map(n => (
          <button key={n} onPointerDown={() => onTap(n)} onClick={() => onTap(n)}
            aria-label={taps.includes(n) ? `${n}, done` : String(n)}
            className={`h-16 rounded-[10px] text-2xl font-extrabold ${taps.includes(n) ? 'text-ink' : 'bg-white text-navy'}`}>
            {taps.includes(n) ? '✓' : n}
          </button>
        ))}
      </div>
    </>
  );
}
