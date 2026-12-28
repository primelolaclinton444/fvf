import { levelName, sizeName } from '@/lib/runs';
import { LOOK_RULE } from '@/lib/look';
import { PICK_RULE, winsName, winsRule } from '@/lib/rps';
import type { GameType, Level } from '@/types/challenge';

const MATH_RULE = 'You get one try at each. A wrong answer adds 5 seconds.';

/**
 * `variantOf` is for a second way to play a game, picked inside that game, so it has no tile of its own.
 * `live` games need both players there at once, playing against a clock.
 */
export type Game = { type: GameType; slug: string; name: string; short: string; how: string; live: boolean; tagline?: string; rule?: string; variantOf?: GameType };

export const GAMES: Game[] = [
  { type: 'SCOUT', slug: 'scout', name: '5 Numbers Scout', short: 'Find five targets fast',
    how: 'You get five target numbers. Find and tap all five on the board as fast as you can.', live: false },
  { type: 'DOWN', slug: 'down', name: '25 Down', short: 'Tap 25 to 1 in order',
    how: 'Tap every number from 25 down to 1. The fastest time wins.', live: false },
  { type: 'UP', slug: 'up', name: '25 Up', short: 'Tap 1 to 25 in order',
    how: 'Tap every number from 1 up to 25. The fastest time wins.', live: false },
  { type: 'DOWN50', slug: '50-down', name: '50 Down', short: 'Tap 50 to 1 in order',
    how: 'Tap every number from 50 down to 1. The fastest time wins.', live: false },
  { type: 'UP50', slug: '50-up', name: '50 Up', short: 'Tap 1 to 50 in order',
    how: 'Tap every number from 1 up to 50. The fastest time wins.', live: false },
  { type: 'MATH', slug: 'math-blitz', name: 'Math Blitz', short: '20 quick sums, no slips',
    how: 'Solve 20 sums as fast as you can. You get one try at each, and every wrong answer adds 5 seconds.', live: false },
  { type: 'SUMMER_TIME', slug: 'summer-time', name: 'Summer Time', short: 'Addition only, 20 sums',
    tagline: 'Every sum counts. Every second matters.', rule: MATH_RULE,
    how: 'Solve 20 sums faster than your opponent. Every wrong answer adds time to your clock.', live: false },
  { type: 'MINUS_MADNESS', slug: 'minus-madness', name: 'Minus Madness', short: 'Subtraction only, 20 questions',
    tagline: 'Every minus counts. Every second matters.', rule: MATH_RULE,
    how: 'Solve 20 subtractions faster than your opponent. Every wrong answer adds time to your clock.', live: false },
  { type: 'SUDOKU', slug: 'sudoku', name: 'Sudoku', short: 'Fill the grid first',
    how: 'Fill the grid so that every row, column and box has 1 to 9. The fastest time wins.', live: false },
  { type: 'SLIDER', slug: 'slider', name: 'Slider Classic', short: 'Slide tiles into order',
    how: 'Slide the tiles until the numbers are in order. The fastest time wins.', live: false },
  { type: 'SLIDER_SHUFFLE', slug: 'slider-shuffle', name: 'Slider Shuffle', short: 'Match a mixed-up pattern',
    how: 'Slide the tiles until they match a shuffled target pattern. The fastest time wins.', live: false },
  { type: 'HANOI', slug: 'tower-of-hanoi', name: 'Tower of Hanoi', short: 'Move the whole stack over',
    how: 'Move every disc to the right-hand peg, one at a time. A bigger disc can never go on a smaller one. The fastest time wins.', live: false },
  { type: 'HANOI_SHUFFLE', variantOf: 'HANOI', slug: 'tower-of-hanoi-shuffle', name: 'Tower of Hanoi Shuffle', short: 'Gather the scattered discs',
    how: 'The discs start spread over the three pegs. Move them all to the right-hand peg, one at a time. A bigger disc can never go on a smaller one. The fastest time wins.', live: false },
  { type: 'LINK', slug: 'link-up', name: 'Link Up', short: 'Join pairs, fill the board',
    how: 'Draw a line between each pair of matching numbers. Lines cannot cross, and together they must fill every square. The fastest time wins.', live: false },
  { type: 'CONNECT4', slug: 'connect4', name: 'Connect 4', short: 'Four in a row, live',
    how: 'Take turns dropping discs. The first to line up four wins.', live: true },
  { type: 'CHESS', slug: 'chess', name: 'Chess', short: 'Checkmate, against the clock',
    how: 'Take turns moving. Trap the other king to win.', live: true },
  { type: 'RPS', slug: 'rock-paper-scissors', name: 'Rock Paper Scissors', short: 'Pick in secret, reveal together',
    how: 'You both pick in secret. Rock breaks scissors, scissors cut paper, and paper covers rock.', live: true },
  { type: 'LOOK', slug: 'made-you-look', name: 'Made You Look', short: 'Point where they look',
    how: 'One of you points and the other looks away, both in secret. Point where they look and you catch them. You take one turn each at pointing, and if only one of you gets a catch, they win the round.', live: true },
];

export const gameBySlug = (slug: string) => GAMES.find(g => g.slug === slug?.toLowerCase());
export const gameByType = (type: GameType) => GAMES.find(g => g.type === type)!;

/** How a match with a chosen length is won, for Rock Paper Scissors and Made You Look. */
export const lengthRule = (type: GameType, wins: number) => `${winsRule(wins)} ${type === 'LOOK' ? LOOK_RULE : PICK_RULE}`;

/** The name of a match, such as "Hard Sudoku", "Slider Shuffle 4x4" or "Rock Paper Scissors (Best of 5)". */
export const matchName = ({ gameType, boardSize, level, winsNeeded }: {
  gameType: GameType; boardSize?: number | null; level?: Level | null; winsNeeded?: number | null;
}) =>
  (level ? `${levelName(level)} ` : '') + gameByType(gameType).name + (boardSize ? ` ${sizeName(boardSize)}` : '')
  + (winsNeeded ? ` (${winsName(winsNeeded)})` : '');
