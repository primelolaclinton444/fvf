'use client';
import { useEffect, useRef, useState } from 'react';
import { press, type BoardProps } from '@/components/play/board';
import { clashes, sameUnit } from '@/lib/runs';

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const ARROWS: Record<string, [across: number, down: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Tap a square, then a digit. Digits that clash turn red. */
export function SudokuBoard({ grid, progress, done, onProgress, clock }: BoardProps) {
  const [at, setAt] = useState(() => grid.indexOf(0));
  const [noting, setNoting] = useState(false);
  const cells = progress.slice(0, 81);
  const notes = progress.slice(81);
  const bad = clashes(cells);
  const left = cells.filter(d => !d).length;

  /** Writes a digit or a note in the chosen square. 0 clears it. */
  const write = (digit: number) => {
    if (done || grid[at]) return;
    const next = [...progress];
    if (digit && noting) {
      if (cells[at]) return;
      next[81 + at] ^= 1 << digit;
    } else {
      next[at] = digit === cells[at] ? 0 : digit;
      next[81 + at] = 0;
      // A placed digit rules out the same note in its row, column and box.
      if (next[at]) for (let i = 0; i < 81; i++) if (sameUnit(i, at)) next[81 + i] &= ~(1 << digit);
    }
    onProgress(next);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const arrow = ARROWS[e.key];
    if (arrow) setAt(((Math.floor(at / 9) + arrow[1] + 9) % 9) * 9 + ((at % 9) + arrow[0] + 9) % 9);
    else if (/^[1-9]$/.test(e.key)) write(Number(e.key));
    else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') write(0);
    else if (e.key === 'n') setNoting(!noting);
    else return;
    e.preventDefault();
  };
  const latest = useRef(onKey);
  latest.current = onKey;
  useEffect(() => {
    const listen = (e: KeyboardEvent) => latest.current(e);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  const shade = (i: number) =>
    bad.has(i) ? 'bg-[#FFC9C4] text-[#7A1420]'
    : i === at ? 'bg-you text-navy'
    : cells[at] && cells[i] === cells[at] ? 'bg-[#FFCBB0] text-navy'
    : sameUnit(i, at) ? 'bg-[#E3EAF4] text-navy' : 'bg-white text-navy';

  return (
    <>
      <div className="flex items-end justify-between">
        <div>
          <div className="text-sm font-semibold">Squares left</div>
          <div className="text-[44px] font-black leading-[1.1]">{done ? 'Done' : left}</div>
        </div>
        {clock}
      </div>
      <div className="grid select-none grid-cols-9 gap-px rounded-lg bg-ink p-0.5">
        {cells.map((d, i) => (
          <button key={i} {...press(() => setAt(i))} aria-pressed={i === at}
            aria-label={`Row ${Math.floor(i / 9) + 1}, column ${i % 9 + 1}, ${d || 'empty'}${grid[i] ? ', printed' : ''}${bad.has(i) ? ', clashes' : ''}`}
            className={`flex aspect-square items-center justify-center border-ink text-[22px] leading-none ${shade(i)} ${grid[i] ? 'font-black' : 'font-medium'} ${i % 9 === 2 || i % 9 === 5 ? 'border-r-2' : ''} ${Math.floor(i / 9) === 2 || Math.floor(i / 9) === 5 ? 'border-b-2' : ''} ${i === at && bad.has(i) ? 'ring-2 ring-inset ring-[#7A1420]' : ''}`}>
            {d || (notes[i] ? (
              <span className="grid h-full w-full grid-cols-3 place-items-center p-px text-[10px] font-bold">
                {DIGITS.map(n => <span key={n}>{notes[i] >> n & 1 ? n : ''}</span>)}
              </span>
            ) : '')}
          </button>
        ))}
      </div>
      <div className="grid select-none grid-cols-9 gap-1">
        {DIGITS.map(n => {
          const used = cells.filter(d => d === n).length >= 9;
          return (
            <button key={n} {...press(() => write(n))} aria-label={`${noting ? 'Note' : 'Write'} ${n}`}
              className={`h-14 rounded-lg bg-white font-extrabold text-navy ${noting ? 'text-base' : 'text-2xl'} ${used ? 'opacity-40' : ''}`}>{n}</button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button {...press(() => setNoting(!noting))} aria-pressed={noting}
          className={`min-h-[48px] rounded-xl border-2 border-ink font-extrabold ${noting ? 'bg-ink text-ground' : ''}`}>Notes {noting ? 'on' : 'off'}</button>
        <button {...press(() => write(0))} className="min-h-[48px] rounded-xl border-2 border-ink font-extrabold">Clear square</button>
      </div>
      {left === 0 && !done && <p role="alert" className="text-center font-bold">Something does not fit yet. Check the red squares.</p>}
    </>
  );
}
