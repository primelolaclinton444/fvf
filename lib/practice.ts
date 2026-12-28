import type { GameType } from '@/types/challenge';

// Best times stay on this device. Storage can be blocked, and practice still works without it.
/** `variant` is a slider size or a Sudoku level, each with its own best time. */
const key = (type: GameType, variant: number | string | null) => `p4s_best_${type}${variant ? `_${variant}` : ''}`;

export function readBest(type: GameType, variant: number | string | null): number | null {
  try {
    const ms = Number(localStorage.getItem(key(type, variant)));
    return ms > 0 ? ms : null;
  } catch { return null; }
}

export function saveBest(type: GameType, variant: number | string | null, ms: number): void {
  try { localStorage.setItem(key(type, variant), String(ms)); } catch { /* not saved */ }
}
