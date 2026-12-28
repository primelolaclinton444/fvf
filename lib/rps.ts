/** Rock Paper Scissors. The database scores coin matches with the same rules (rps_finish_round in 0014_rock_paper_scissors.sql). */
import type { RpsPick } from '@/types/challenge';

export const PICKS: RpsPick[] = ['ROCK', 'PAPER', 'SCISSORS'];
export const pickName = (pick: RpsPick) => ({ ROCK: 'Rock', PAPER: 'Paper', SCISSORS: 'Scissors' })[pick];

/** Shared with Made You Look. Rounds to win: 1 round, best of 3, best of 5. The database accepts only these. */
export const WINS = [1, 2, 3];
/** A match length from a link. One round unless it says otherwise. */
export const winsFromParam = (text: string | null | undefined) => WINS.find(w => String(w) === text) ?? WINS[0];
export const winsName = (wins: number) => (wins === 1 ? '1 round' : `Best of ${wins * 2 - 1}`);
export const winsRule = (wins: number) => (wins === 1 ? 'One round decides the match.' : `The first to win ${wins} rounds wins the match.`);

/** Time to pick, also in Made You Look. Keep in step with rps_round_ends in the database. */
export const PICK_MS = 10_000;
export const PICK_RULE = `You each get ${PICK_MS / 1000} seconds to pick, or you lose the round. A tie is played again.`;

const BEATS: Record<RpsPick, [loser: RpsPick, verb: string]> = {
  ROCK: ['SCISSORS', 'breaks'],
  PAPER: ['ROCK', 'covers'],
  SCISSORS: ['PAPER', 'cuts'],
};

export type Round = { mine: RpsPick | null; theirs: RpsPick | null; won: boolean | null };

/** Whether `mine` wins, or null for a tie. */
export const beats = (mine: RpsPick, theirs: RpsPick) => (mine === theirs ? null : BEATS[mine][0] === theirs);

/** Why a round went the way it did, such as "Paper covers rock." */
export function reason({ mine, theirs, won }: Round, friend: string): string {
  if (!mine && !theirs) return 'Neither of you picked in time.';
  if (!mine) return 'You did not pick in time.';
  if (!theirs) return `${friend} did not pick in time.`;
  if (won === null) return `You both picked ${pickName(mine).toLowerCase()}.`;
  const [loser, verb] = BEATS[won ? mine : theirs];
  return `${pickName(won ? mine : theirs)} ${verb} ${pickName(loser).toLowerCase()}.`;
}
