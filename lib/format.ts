export const coins = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'coin' : 'coins'}`;

/** A run time, such as 21.43s. */
export const runTime = (ms: number) => `${(ms / 1000).toFixed(2)}s`;

/** Time left, such as "23 hours", "4 min" or "12 sec". */
export function timeLeft(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s < 60) return `${s} sec`;
  const m = Math.ceil(s / 60);
  if (m < 120) return `${m} min`;
  return `${Math.round(s / 3600)} hours`;
}
