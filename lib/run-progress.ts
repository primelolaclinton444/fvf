// Keeps an unfinished coin run on this device, so a reload does not lose a
// half-done puzzle. The clock is in the database and keeps running regardless.
const key = (code: string) => `p4s_run_${code}`;

export function readProgress(code: string): number[] | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key(code)) ?? 'null');
    return Array.isArray(saved) && saved.every(Number.isInteger) ? saved : null;
  } catch { return null; }
}

export function saveProgress(code: string, progress: number[]): void {
  try { localStorage.setItem(key(code), JSON.stringify(progress)); } catch { /* not saved */ }
}

export function clearProgress(code: string): void {
  try { localStorage.removeItem(key(code)); } catch { /* nothing to clear */ }
}
