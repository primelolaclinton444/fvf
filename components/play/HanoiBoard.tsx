'use client';
import { useMemo, useState } from 'react';
import { press, type BoardProps } from '@/components/play/board';
import { discMove, GOAL_PEG, moveDiscs, PEGS } from '@/lib/runs';

const PEG_NAMES = ['Left peg', 'Middle peg', 'Right peg'];
const COLORS = ['#FF7A3D', '#FFD34E', '#7CC4F5', '#8FD6A0', '#F2A7C3', '#C3B1F2'];

/** Tap a peg to lift its top disc, then tap where it goes. Dragging from peg to peg works too. */
export function HanoiBoard({ grid, progress: moves, done, onProgress, clock }: BoardProps) {
  const pegs = useMemo(() => moveDiscs(grid, moves), [grid, moves]);
  /** The peg whose top disc is lifted, and the peg it hovers over. */
  const [lifted, setLifted] = useState<number | null>(null);
  const [over, setOver] = useState(0);
  const [note, setNote] = useState('');
  const top = lifted === null ? -1 : pegs.indexOf(lifted);

  const drop = (peg: number) => {
    setLifted(null);
    if (peg === lifted) return;
    const move = discMove(pegs, lifted!, peg);
    if (move === null) setNote('That disc is too big to go there.');
    else onProgress([...moves, move]);
  };
  const tap = (peg: number) => {
    if (done) return;
    setNote('');
    if (lifted !== null) drop(peg);
    else if (pegs.includes(peg)) { setLifted(peg); setOver(peg); }
  };
  const pegUnder = (e: React.PointerEvent) => {
    const { left, width } = e.currentTarget.getBoundingClientRect();
    return Math.min(2, Math.max(0, Math.floor((e.clientX - left) / width * 3)));
  };

  return (
    <>
      <div className="flex items-end justify-between">
        <div>
          <div className="text-sm font-semibold">Moves</div>
          <div className="text-[44px] font-black leading-[1.1] tabular-nums">{moves.length}</div>
        </div>
        {clock}
      </div>
      <div className="grid touch-none select-none grid-cols-3 rounded-2xl bg-white p-1.5 text-navy"
        onPointerMove={e => { if (lifted !== null && e.buttons) setOver(pegUnder(e)); }}
        onPointerUp={e => { if (lifted !== null && pegUnder(e) !== lifted) drop(pegUnder(e)); }}>
        {PEGS.map(peg => {
          const discs = pegs.flatMap((at, i) => (at === peg && i !== top ? [i] : []));
          return (
            <button key={peg} {...press(() => tap(peg))} aria-pressed={peg === lifted}
              aria-label={`${PEG_NAMES[peg]}${peg === GOAL_PEG ? ', the goal' : ''}. ${discs.length ? `Discs from the top: ${discs.map(i => i + 1).join(', ')}` : 'Empty'}${peg === lifted ? `. Disc ${top + 1} is lifted` : ''}`}
              className={`flex h-[300px] flex-col items-center rounded-xl px-0.5 pb-2 pt-3 ${peg === GOAL_PEG ? 'bg-[#E4F3E8]' : ''}`}>
              <span className="flex h-9 w-full justify-center">{top >= 0 && over === peg && <Disc i={top} count={grid.length} />}</span>
              <span className="relative flex w-full flex-1 flex-col items-center justify-end border-b-[6px] border-navy">
                <span className="absolute bottom-0 h-[212px] w-2 rounded-t-full bg-navy" />
                {discs.map(i => <Disc key={i} i={i} count={grid.length} />)}
              </span>
              <span className="pt-1.5 text-sm font-extrabold">{peg === GOAL_PEG ? 'Goal' : '\u00a0'}</span>
            </button>
          );
        })}
      </div>
      <p className="min-h-[23px] text-[15px] font-semibold" role="status">{note || 'Tap a peg to lift its top disc, then tap where it goes.'}</p>
    </>
  );
}

function Disc({ i, count }: { i: number; count: number }) {
  return (
    <span className="relative flex h-8 shrink-0 items-center justify-center rounded-full border-2 border-navy text-sm font-black"
      style={{ width: `${34 + 66 * i / (count - 1)}%`, background: COLORS[i] }}>{i + 1}</span>
  );
}

export function HanoiArt() {
  return (
    <svg viewBox="0 0 120 102" aria-hidden="true" className="h-[102px] w-full" stroke="#14213D" strokeWidth="3" strokeLinecap="round">
      <path d="M8 88H112M34 24V88M88 24V88" />
      {[[34, 72, 46, 2], [34, 57, 34, 1], [88, 72, 22, 0]].map(([x, y, w, c]) =>
        <rect key={c} x={x - w / 2} y={y} width={w} height="15" rx="7.5" fill={COLORS[c]} />)}
    </svg>
  );
}
