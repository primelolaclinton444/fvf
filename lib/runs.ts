/**
 * The rules of the games played alone against the clock. The database holds the
 * same rules for coin matches (run_board and check_run in
 * 0013_math_games_and_sudoku_levels.sql). Change both together.
 */
import { SUDOKU_BANK } from '@/lib/sudoku-bank';
import type { GameType, Level } from '@/types/challenge';

/**
 * `grid` is what the player works on and `targets` is what they aim for.
 * Math games: three numbers for each sum. Sudoku: 81 cells, 0 for empty.
 * Sliders: the tiles row by row, 0 for the gap.
 */
export type Puzzle = { grid: number[]; targets: number[] | null };

export const SIZES = [3, 4, 6];
export const isSlider = (type: GameType) => type === 'SLIDER' || type === 'SLIDER_SHUFFLE';
/** A slider size from a link or the size picker. 3x3 unless it says otherwise. */
export const sizeFromParam = (text: string | null | undefined) => SIZES.find(s => String(s) === text) ?? SIZES[0];
export const LEVELS: Level[] = ['EASY', 'MEDIUM', 'HARD'];
/** A Sudoku level from a link. Medium unless it says otherwise. */
export const levelFromParam = (text: string | null | undefined) => LEVELS.find(l => l === text) ?? 'MEDIUM';
export const levelName = (level: Level) => ({ EASY: 'Easy', MEDIUM: 'Medium', HARD: 'Hard' })[level];
export const sizeName = (size: number) => `${size}x${size}`;

/** The last number in a counting game, or 0 for other games. */
export const lastNumber = (type: GameType) =>
  type === 'UP' || type === 'DOWN' ? 25 : type === 'UP50' || type === 'DOWN50' ? 50 : 0;

/** The number to tap next in a counting game. */
export const nextNumber = (type: GameType, taps: number[]) =>
  type === 'UP' || type === 'UP50' ? taps.length + 1 : lastNumber(type) - taps.length;

/** Whether `n` is a right number to tap now. */
export const isWanted = (type: GameType, targets: number[] | null, taps: number[], n: number) =>
  type === 'SCOUT' ? !!targets?.includes(n) && !taps.includes(n) : n === nextNumber(type, taps);

// ─── Math games ─────────────────────────────────────────────────────────────
export const isMath = (type: GameType) => type === 'MATH' || type === 'SUMMER_TIME' || type === 'MINUS_MADNESS';
export const SUMS = 20;
export const WRONG_ANSWER_MS = 5000;

export function sumAt(grid: number[], i: number): { text: string; answer: number } {
  const [a, sign, b] = grid.slice(i * 3, i * 3 + 3);
  return { text: `${a} ${' +−×÷'[sign]} ${b}`, answer: [0, a + b, a - b, a * b, a / b][sign] };
}

export const mistakesIn = (type: GameType, grid: number[], progress: number[]) =>
  isMath(type) ? progress.filter((answer, i) => answer !== sumAt(grid, i).answer).length : 0;

// ─── Sudoku ──────────────────────────────────────────────────────────────────
const box = (i: number) => Math.floor(i / 27) * 3 + Math.floor((i % 9) / 3);
export const sameUnit = (i: number, j: number) =>
  Math.floor(i / 9) === Math.floor(j / 9) || i % 9 === j % 9 || box(i) === box(j);

/** Cells that repeat a digit in their row, column or box. */
export const clashes = (cells: number[]) =>
  new Set(cells.flatMap((d, i) => (d && cells.some((e, j) => j !== i && e === d && sameUnit(i, j)) ? [i] : [])));

/** 81 cells, then 81 sets of pencil marks, one bit for each digit. */
export const sudokuStart = (grid: number[]) => [...grid, ...grid.map(() => 0)];

// ─── Sliders ─────────────────────────────────────────────────────────────────
/** The board after some slides. A move is the square of the tile that slid into the gap. */
export function slide(grid: number[], moves: number[]): number[] {
  const b = [...grid];
  let gap = b.indexOf(0);
  for (const m of moves) { b[gap] = b[m]; b[m] = 0; gap = m; }
  return b;
}

/** The slides made by pressing a square: every tile between it and the gap moves. None if not in line. */
export function slidesFor(board: number[], size: number, square: number): number[] {
  const gap = board.indexOf(0);
  const sameRow = Math.floor(gap / size) === Math.floor(square / size);
  if (gap === square || (!sameRow && gap % size !== square % size)) return [];
  const step = Math.sign(square - gap) * (sameRow ? 1 : size);
  return Array.from({ length: Math.abs((square - gap) / step) }, (_, i) => gap + step * (i + 1));
}

const inOrder = (size: number) => Array.from({ length: size * size - 1 }, (_, i) => i + 1);

export const sliderTarget = (type: GameType, size: number) =>
  [...(type === 'SLIDER_SHUFFLE' ? shuffled(inOrder(size)) : inOrder(size)), 0];

/** How many pairs of tiles are out of order. Two boards can reach each other only if both counts are odd, or both even. */
const disorder = (tiles: number[]) =>
  tiles.reduce((sum, n, i) => sum + tiles.slice(i + 1).filter(m => m < n).length, 0);

function sliderStart(target: number[], size: number): number[] {
  const goal = target.slice(0, -1);
  for (;;) {
    const tiles = shuffled(goal);
    if ((disorder(tiles) + disorder(goal)) % 2) [tiles[0], tiles[1]] = [tiles[1], tiles[0]];
    const away = tiles.reduce((sum, n, i) => {
      const j = goal.indexOf(n);
      return sum + Math.abs(Math.floor(i / size) - Math.floor(j / size)) + Math.abs(i % size - j % size);
    }, 0);
    if (away >= size * size) return [...tiles, 0];   // otherwise nearly solved already
  }
}

// ─── Every game ──────────────────────────────────────────────────────────────
export function isFinished(type: GameType, { grid, targets }: Puzzle, progress: number[]): boolean {
  if (type === 'SCOUT') return progress.length === 5;
  if (isMath(type)) return progress.length === SUMS;
  if (type === 'SUDOKU') return progress.slice(0, 81).every(Boolean) && !clashes(progress.slice(0, 81)).size;
  if (isSlider(type)) return slide(grid, progress).join() === targets!.join();
  return progress.length === lastNumber(type);
}

/** What the database checks when a run is sent in. */
export const movesToSend = (type: GameType, progress: number[]) => (type === 'SUDOKU' ? progress.slice(0, 81) : progress);

function shuffled<T>(list: T[]): T[] {
  const n = [...list];
  for (let i = n.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [n[i], n[j]] = [n[j], n[i]];
  }
  return n;
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const pairs = (a: number[], b: number[]) => a.flatMap(x => b.map(y => [x, y]));

/** Math Blitz mixes five of each kind. The other two are 20 of one kind. */
function mathSums(type: GameType): number[] {
  const small = range(3, 12);
  const kinds = type === 'SUMMER_TIME' ? [1] : type === 'MINUS_MADNESS' ? [2] : [1, 2, 3, 4];
  const pick = (all: number[][], sign: number) => shuffled(all).slice(0, kinds.includes(sign) ? SUMS / kinds.length : 0).map(([a, b]) => [a, sign, b]);
  return shuffled([
    ...pick(pairs(range(12, 89), range(12, 89)), 1),
    ...pick(pairs(range(30, 99), range(11, 94)).filter(([a, b]) => a - b >= 5), 2),
    ...pick(pairs(small, small), 3),
    ...pick(pairs(small, small).map(([q, b]) => [q * b, b]), 4),
  ]).flat();
}

function sudoku(level: Level): number[] {
  const puzzle = shuffled(SUDOKU_BANK[level])[0];
  const digits = [0, ...shuffled(range(1, 9))];
  const lines = () => shuffled([0, 1, 2]).flatMap(band => shuffled([0, 1, 2]).map(r => band * 3 + r));
  const rows = lines(), cols = lines(), turn = Math.random() < 0.5;
  return range(0, 80).map(i => {
    const r = rows[Math.floor(i / 9)], c = cols[i % 9];
    return digits[Number(puzzle[turn ? c * 9 + r : r * 9 + c])];
  });
}

/** A fresh puzzle for Practice. Coin matches get theirs from the database. */
export function newPuzzle(type: GameType, size: number, level: Level, target: number[] | null): Puzzle {
  if (isMath(type)) return { grid: mathSums(type), targets: null };
  if (type === 'SUDOKU') return { grid: sudoku(level), targets: null };
  if (target) return { grid: sliderStart(target, size), targets: target };
  return {
    grid: shuffled(range(1, lastNumber(type) || 25)),
    targets: type === 'SCOUT' ? shuffled(range(1, 25)).slice(0, 5) : null,
  };
}
