export const coins = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'coin' : 'coins'}`;

/** A run time, such as 21.43s or 4m 07.50s. */
export function runTime(ms: number, digits = 2): string {
  const s = Number((ms / 1000).toFixed(digits));
  if (s < 60) return `${s.toFixed(digits)}s`;
  return `${Math.floor(s / 60)}m ${(s % 60).toFixed(digits).padStart(digits + 3, '0')}s`;
}

/** Time left, such as "23 hours", "4 min" or "12 sec". */
export function timeLeft(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s < 60) return `${s} sec`;
  const m = Math.ceil(s / 60);
  if (m < 120) return `${m} min`;
  return `${Math.round(s / 3600)} hours`;
}
