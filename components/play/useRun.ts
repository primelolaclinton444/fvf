'use client';
import { useCallback, useRef, useState } from 'react';
import { isFinished, mistakesIn, sudokuStart, WRONG_ANSWER_MS, type Puzzle } from '@/lib/runs';
import type { GameType } from '@/types/challenge';

/**
 * The last tap counts as the finger lands, and the next screen can appear before it
 * lifts. This stops that same tap from pressing whatever is now underneath.
 */
function ignoreClicksBriefly() {
  const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
  window.addEventListener('click', stop, true);
  setTimeout(() => window.removeEventListener('click', stop, true), 600);
}

/** One timed go at a puzzle, the same in Practice and in coin matches. */
export function useRun(type: GameType) {
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [progress, setProgress] = useState<number[]>([]);
  const [doneMs, setDoneMs] = useState<number | null>(null);
  const start = useRef({ steady: 0, wall: 0 });

  /** Time since the start. The steady clock can stop while a phone sleeps, so a big gap uses the wall clock. */
  const elapsed = useCallback(() => {
    const steady = performance.now() - start.current.steady;
    const wall = Date.now() - start.current.wall;
    return wall - steady > 2000 ? wall : steady;
  }, []);

  /** Shows the puzzle and starts the clock. Returns the progress it opened with. */
  const open = (p: Puzzle, alreadyMs = 0, saved: number[] | null = null) => {
    start.current = { steady: performance.now() - alreadyMs, wall: Date.now() - alreadyMs };
    const from = saved ?? (type === 'SUDOKU' ? sudokuStart(p.grid) : []);
    setPuzzle(p); setProgress(from); setDoneMs(null);
    return from;
  };

  /** Records progress. Returns the clock time if that finished the puzzle, and null if not. */
  const advance = (p: Puzzle, next: number[]): number | null => {
    setProgress(next);
    if (!isFinished(type, p, next)) return null;
    const ms = elapsed();
    ignoreClicksBriefly();
    setDoneMs(ms);
    return ms;
  };

  const reset = () => { setPuzzle(null); setProgress([]); setDoneMs(null); };
  const penaltyFor = (at: number[]) => (puzzle ? mistakesIn(type, puzzle.grid, at) * WRONG_ANSWER_MS : 0);
  return { puzzle, progress, doneMs, penaltyMs: penaltyFor(progress), penaltyFor, elapsed, open, advance, reset };
}

export type Run = ReturnType<typeof useRun>;
