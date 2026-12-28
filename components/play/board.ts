import type { GameType } from '@/types/challenge';

/** What every game's board is given. `onProgress` takes the whole new progress. */
export type BoardProps = {
  type: GameType; grid: number[]; targets: number[] | null; progress: number[]; done: boolean;
  onProgress: (next: number[]) => void; clock: React.ReactNode;
};

/** Reacts as soon as a finger lands. The click is for keyboards and screen readers, and would otherwise count twice. */
export const press = (act: () => void) => ({
  onPointerDown: (e: React.PointerEvent) => { if (e.button === 0) act(); },
  onClick: (e: React.MouseEvent) => { if (e.detail === 0) act(); },
});
