'use client';
import type { BoardProps } from '@/components/play/board';
import { isWanted, nextNumber } from '@/lib/runs';

/** Scout and the counting games: the targets, and 25 or 50 tiles to tap. */
export function NumberBoard({ type, grid, targets, progress: taps, done, onProgress, clock }: BoardProps) {
  const scout = type === 'SCOUT';
  const tile = grid.length > 25 ? 'h-11 rounded-lg text-xl' : 'h-16 rounded-[10px] text-2xl';
  const tap = (n: number) => { if (!done && isWanted(type, targets, taps, n)) onProgress([...taps, n]); };
  return (
    <>
      <div className="flex items-end justify-between">
        <div>
          <div className="text-sm font-semibold">{scout ? 'Found' : 'Tap next'}</div>
          <div className="text-[44px] font-black leading-[1.1]">
            {scout ? `${taps.length} of 5` : done ? 'Done' : nextNumber(type, taps)}
          </div>
        </div>
        {clock}
      </div>
      {scout && (
        <div className="grid grid-cols-5 gap-2">
          {targets!.map(n => (
            <span key={n} className={`rounded-lg py-2 text-center text-xl font-extrabold text-navy ${taps.includes(n) ? 'bg-you line-through' : 'bg-white'}`}>{n}</span>
          ))}
        </div>
      )}
      <div className={`grid select-none grid-cols-5 ${grid.length > 25 ? 'gap-1.5' : 'gap-2'}`}>
        {grid.map(n => (
          <button key={n} onPointerDown={() => tap(n)} onClick={() => tap(n)}
            aria-label={taps.includes(n) ? `${n}, done` : String(n)}
            className={`${tile} font-extrabold ${taps.includes(n) ? 'text-ink' : 'bg-white text-navy'}`}>
            {taps.includes(n) ? '✓' : n}
          </button>
        ))}
      </div>
    </>
  );
}
