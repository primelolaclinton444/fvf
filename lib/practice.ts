import type { GameType } from '@/types/challenge';

export function shuffledBoard(): number[] {
  const n = Array.from({ length: 25 }, (_, i) => i + 1);
  for (let i = n.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [n[i], n[j]] = [n[j], n[i]];
  }
  return n;
}

// Best times stay on this device. Storage can be blocked, and practice still works without it.
const key = (type: GameType) => `p4s_best_${type}`;

export function readBest(type: GameType): number | null {
  try {
    const ms = Number(localStorage.getItem(key(type)));
    return ms > 0 ? ms : null;
  } catch { return null; }
}

export function saveBest(type: GameType, ms: number): void {
  try { localStorage.setItem(key(type), String(ms)); } catch { /* not saved */ }
}
