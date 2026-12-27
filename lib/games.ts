import type { GameType } from '@/types/challenge';

export type Game = { type: GameType; slug: string; name: string; short: string; how: string };

export const GAMES: Game[] = [
  { type: 'SCOUT', slug: 'scout', name: '5 Numbers Scout', short: 'Find five targets fast',
    how: 'You get five target numbers. Find and tap all five on the board as fast as you can.' },
  { type: 'DOWN', slug: 'down', name: '25 Down', short: 'Tap 25 to 1 in order',
    how: 'Tap every number from 25 down to 1. The fastest time wins.' },
  { type: 'UP', slug: 'up', name: '25 Up', short: 'Tap 1 to 25 in order',
    how: 'Tap every number from 1 up to 25. The fastest time wins.' },
  { type: 'CONNECT4', slug: 'connect4', name: 'Connect 4', short: 'Four in a row, live',
    how: 'Take turns dropping discs. The first to line up four wins.' },
];

export const gameBySlug = (slug: string) => GAMES.find(g => g.slug === slug?.toLowerCase());
export const gameByType = (type: GameType) => GAMES.find(g => g.type === type)!;
