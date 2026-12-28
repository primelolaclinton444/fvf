'use client';
import { useMemo } from 'react';
import { press, type BoardProps } from '@/components/play/board';
import { sizeName, slide, slidesFor } from '@/lib/runs';

const TEXT: Record<number, string> = { 3: 'text-5xl', 4: 'text-3xl', 6: 'text-xl' };

/** Tap a tile in line with the gap to slide it, along with any tiles between. */
export function SliderBoard({ type, grid, targets, progress: moves, done, onProgress, clock }: BoardProps) {
  const size = Math.sqrt(grid.length);
  const board = useMemo(() => slide(grid, moves), [grid, moves]);
  const push = (square: number) => {
    const more = done ? [] : slidesFor(board, size, square);
    if (more.length) onProgress([...moves, ...more]);
  };
  return (
    <>
      <div className="flex items-end justify-between gap-3">
        {type === 'SLIDER_SHUFFLE'
          ? <div><div className="mb-1 text-sm font-semibold">Match this</div><div className="w-[150px]"><Pattern tiles={targets!} small /></div></div>
          : <div><div className="text-sm font-semibold">Moves</div><div className="text-[44px] font-black leading-[1.1]">{moves.length}</div></div>}
        <div>
          {clock}
          {type === 'SLIDER_SHUFFLE' && <div className="text-right font-semibold tabular-nums">{moves.length} moves</div>}
        </div>
      </div>
      <div className="grid touch-none select-none gap-1 rounded-2xl bg-ink p-1.5" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>
        {board.map((n, square) => n === 0
          ? <span key="gap" className="aspect-square" />
          : <button key={n} {...press(() => push(square))}
              aria-label={`${n}, row ${Math.floor(square / size) + 1}, column ${square % size + 1}${n === targets![square] ? ', in place' : ''}`}
              className={`aspect-square rounded-lg font-black tabular-nums text-navy ${TEXT[size]} ${n === targets![square] ? 'bg-you' : 'bg-white'}`}>{n}</button>)}
      </div>
      <p className="text-[15px] font-semibold">Tiles turn orange in the right place.</p>
    </>
  );
}

/** A finished board to look at, not to play. */
function Pattern({ tiles, small }: { tiles: number[]; small?: boolean }) {
  const size = Math.sqrt(tiles.length);
  const text = small ? { 3: 'text-xl', 4: 'text-base', 6: 'text-[13px]' }[size] : TEXT[size];
  return (
    <div role="img" aria-label={`Target pattern: ${tiles.map(n => n || 'gap').join(', ')}`}
      className={`grid select-none bg-ink ${small ? 'gap-px rounded-lg p-0.5' : 'gap-1 rounded-2xl p-1.5'}`} style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>
      {tiles.map(n => (
        <span key={n} className={`flex aspect-square items-center justify-center font-black leading-none tabular-nums ${small ? 'rounded-[3px]' : 'rounded-lg'} ${text} ${n ? 'bg-white text-navy' : ''}`}>{n || ''}</span>
      ))}
    </div>
  );
}

/** Shown before Start, so nobody loses time reading it. */
export function TargetPattern({ tiles }: { tiles: number[] }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-extrabold">Target pattern, {sizeName(Math.sqrt(tiles.length))}</h2>
      <Pattern tiles={tiles} />
    </section>
  );
}
