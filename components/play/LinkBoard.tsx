'use client';
import { useMemo, useRef, useState } from 'react';
import type { BoardProps } from '@/components/play/board';
import { drawLine, isFinished, isJoined, linesFrom, linesToProgress, pickUpLine } from '@/lib/runs';

const COLORS = ['#D7263D', '#1F5FD0', '#1B8A4B', '#8A2BC2', '#C95508', '#0A7E8C', '#7A4A21', '#D6358F', '#3A4256'];
const ARROWS: Record<string, [across: number, down: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Drag from a number to draw its line. Touch a line to carry on from that square. */
export function LinkBoard({ type, grid, targets, progress, done, onProgress, clock }: BoardProps) {
  const size = Math.sqrt(grid.length);
  const lines = useMemo(() => linesFrom(grid, progress), [grid, progress]);
  /** The newest progress. Moves can arrive faster than the board is redrawn. */
  const latest = useRef(progress);
  latest.current = progress;
  /** The pair being drawn. */
  const pair = useRef<number | null>(null);
  const [drawing, setDrawing] = useState<number | null>(null);
  /** The keyboard's square, shown only once a key is used. */
  const [at, setAt] = useState<number | null>(null);

  const joined = lines.filter(line => isJoined(grid, line)).length;
  const left = grid.length - lines.reduce((sum, line) => sum + line.length, 0);

  const hold = (p: number | null) => { pair.current = p; setDrawing(p); };
  const change = (next: number[][]) => {
    const to = linesToProgress(next);
    if (to.join() === latest.current.join()) return;
    latest.current = to;
    onProgress(to);
  };
  const over = () => done || isFinished(type, { grid, targets }, latest.current);

  const pickUp = (square: number) => {
    const got = over() ? null : pickUpLine(grid, linesFrom(grid, latest.current), square);
    hold(got && got.pair);
    if (got) change(got.lines);
  };
  const drawTo = (square: number) => {
    if (pair.current === null || over()) return;
    const next = drawLine(grid, linesFrom(grid, latest.current), pair.current, square);
    // A joined line is let go, so that a wobble at the end cannot undo it.
    if (isJoined(grid, next[pair.current])) hold(null);
    change(next);
  };

  const squareAt = (box: DOMRect, x: number, y: number) => {
    const cell = (part: number, whole: number) => Math.min(size - 1, Math.max(0, Math.floor(part / whole * size)));
    return cell(y - box.top, box.height) * size + cell(x - box.left, box.width);
  };
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setAt(null);
    pickUp(squareAt(e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY));
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pair.current === null || !e.isPrimary || !e.buttons) return;
    const box = e.currentTarget.getBoundingClientRect();
    // A fast finger crosses several squares between redraws. These are the points in between.
    const between = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const point of between.length ? between : [e.nativeEvent]) drawTo(squareAt(box, point.clientX, point.clientY));
  };
  const onUp = (e: React.PointerEvent) => { if (e.isPrimary) hold(null); };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const arrow = ARROWS[e.key];
    const from = at ?? grid.findIndex(Boolean);
    if (arrow) {
      const col = from % size + arrow[0], row = Math.floor(from / size) + arrow[1];
      if (col >= 0 && row >= 0 && col < size && row < size) {
        const to = row * size + col;
        const p = pair.current;
        drawTo(to);
        // While drawing, the square stays on the end of the line.
        const line = p === null ? [] : linesFrom(grid, latest.current)[p];
        setAt(p === null ? to : line[line.length - 1] ?? from);
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      setAt(from);
      if (pair.current === null) pickUp(from); else hold(null);
    } else return;
    e.preventDefault();
  };

  const middle = (square: number) => [square % size + 0.5, Math.floor(square / size) + 0.5];
  const pairAt = (square: number) => (grid[square] || lines.findIndex(line => line.includes(square)) + 1);

  return (
    <>
      <div className="flex items-end justify-between">
        <div>
          <div className="text-sm font-semibold">Squares left</div>
          <div className="text-[44px] font-black leading-[1.1] tabular-nums">{done ? 'Done' : left}</div>
        </div>
        <div>
          {clock}
          <div className="text-right font-semibold tabular-nums">{joined} of {lines.length} pairs joined</div>
        </div>
      </div>
      <div tabIndex={0} role="application" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKeyDown}
        aria-label={`Link Up board, ${size} by ${size}. Use the arrow keys to move. Press Enter on a number to start its line, and Enter again to stop.`}
        className="aspect-square cursor-pointer touch-none select-none overflow-hidden rounded-xl border-[3px] border-navy bg-white">
        <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="block h-full w-full">
          {lines.flatMap((line, i) => (line.length > 1 ? line : []).map(square =>
            <rect key={square} x={square % size} y={Math.floor(square / size)} width="1" height="1" fill={COLORS[i]} opacity="0.2" />))}
          <path d={Array.from({ length: size - 1 }, (_, i) => `M${i + 1} 0V${size}M0 ${i + 1}H${size}`).join('')} stroke="#14213D" strokeOpacity="0.35" strokeWidth="0.025" />
          {lines.map((line, i) => line.length > 1 &&
            <polyline key={i} points={line.map(middle).join(' ')} fill="none" stroke={COLORS[i]} strokeWidth="0.32" strokeLinecap="round" strokeLinejoin="round" />)}
          {grid.map((n, square) => {
            if (!n) return null;
            const [x, y] = middle(square);
            return (
              <g key={square}>
                <circle cx={x} cy={y} r={drawing === n - 1 ? 0.44 : 0.38} fill={COLORS[n - 1]} />
                <text x={x} y={y} dy="0.35em" textAnchor="middle" fontSize="0.48" fontWeight="800" fill="#FFFFFF">{n}</text>
              </g>
            );
          })}
          {at !== null && <rect x={at % size + 0.05} y={Math.floor(at / size) + 0.05} width="0.9" height="0.9" fill="none" stroke="#14213D" strokeWidth="0.09" />}
        </svg>
      </div>
      {at !== null && (
        <p className="sr-only" role="status">
          Row {Math.floor(at / size) + 1}, column {at % size + 1}, {pairAt(at) ? `${grid[at] ? 'number' : 'line'} ${pairAt(at)}` : 'empty'}{drawing !== null && `, drawing line ${drawing + 1}`}
        </p>
      )}
      {!done && joined === lines.length && left > 0
        ? <p role="alert" className="font-bold">Every pair is joined, but {left === 1 ? '1 square is' : `${left} squares are`} still empty. The lines must fill the board.</p>
        : <p className="text-[15px] font-semibold">Drag from number to number. Fill every square. Touch a line to redraw it from there.</p>}
      <button className="min-h-[48px] rounded-xl border-2 border-ink font-extrabold disabled:opacity-60" disabled={done || left === grid.length}
        onClick={() => { hold(null); change(lines.map(() => [])); }}>Clear all lines</button>
    </>
  );
}

export function LinkArt() {
  return (
    <svg viewBox="0 0 3 3" aria-hidden="true" className="mx-auto h-[102px] rounded-md bg-[#E3EAF4]">
      <path d="M1 0V3M2 0V3M0 1H3M0 2H3" stroke="#FFFFFF" strokeWidth="0.06" />
      {[['0.5,0.5 0.5,2.5 1.5,2.5', 0], ['1.5,0.5 1.5,1.5', 2], ['2.5,0.5 2.5,2.5', 1]].map(([points, c]) => {
        const spots = String(points).split(' ').map(p => p.split(','));
        return (
          <g key={c} fill={COLORS[Number(c)]}>
            <polyline points={String(points)} fill="none" stroke={COLORS[Number(c)]} strokeWidth="0.28" strokeLinejoin="round" />
            {[spots[0], spots[spots.length - 1]].map(([x, y]) => <circle key={x + y} cx={x} cy={y} r="0.34" />)}
          </g>
        );
      })}
    </svg>
  );
}
