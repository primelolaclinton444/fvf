import type { GameType } from '@/types/challenge';

// Best times stay on this device. Storage can be blocked, and practice still works without it.
const key = (type: GameType, size: number | null) => `p4s_best_${type}${size ? `_${size}` : ''}`;

export function readBest(type: GameType, size: number | null): number | null {
  try {
    const ms = Number(localStorage.getItem(key(type, size)));
    return ms > 0 ? ms : null;
  } catch { return null; }
}

export function saveBest(type: GameType, size: number | null, ms: number): void {
  try { localStorage.setItem(key(type, size), String(ms)); } catch { /* not saved */ }
}
