/** A match has a clock for each move, or one for the whole game. The database allows only these. */
export type Speed = { moveSeconds: number } | { clockSeconds: number; incrementSeconds: number };

export const MOVE_SPEEDS: Speed[] = [5, 10, 30].map(moveSeconds => ({ moveSeconds }));
export const GAME_SPEEDS: Speed[] = [[60, 0], [180, 0], [300, 0], [600, 0], [900, 0], [1800, 0], [180, 2], [300, 3]]
  .map(([clockSeconds, incrementSeconds]) => ({ clockSeconds, incrementSeconds }));
export const DEFAULT_SPEED = MOVE_SPEEDS[1];
export const DEFAULT_GAME_SPEED = GAME_SPEEDS[2];

type Stored = { moveSeconds: number | null; clockSeconds?: number | null; incrementSeconds?: number };

/** The speed of a match or invite, or null when it is not chess. */
export const speedOf = ({ moveSeconds, clockSeconds, incrementSeconds }: Stored): Speed | null =>
  clockSeconds ? { clockSeconds, incrementSeconds: incrementSeconds ?? 0 } : moveSeconds ? { moveSeconds } : null;

/** Such as "10 sec", "3 min" or "3 min + 2 sec". */
export const speedName = (s: Speed) => 'moveSeconds' in s ? `${s.moveSeconds} sec`
  : `${s.clockSeconds / 60} min${s.incrementSeconds ? ` + ${s.incrementSeconds} sec` : ''}`;

export const speedRule = (s: Speed) => {
  if ('moveSeconds' in s) return `You each get ${s.moveSeconds} seconds for every move.`;
  const minutes = s.clockSeconds / 60;
  return `You each get ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} for the whole game${s.incrementSeconds ? `, plus ${s.incrementSeconds} seconds after every move` : ''}.`;
};

/** Carries a speed to the rematch page. */
export const speedParam = (s: Speed) => 'moveSeconds' in s ? `${s.moveSeconds}` : `${s.clockSeconds}-${s.incrementSeconds}`;
export const speedFromParam = (text: string | null) =>
  [...MOVE_SPEEDS, ...GAME_SPEEDS].find(s => speedParam(s) === text) ?? DEFAULT_SPEED;

/** A chess clock, such as 2:05. */
export const clockTime = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
