/** Made You Look. The database scores coin matches with the same rules (look_finish_turn in 0015_made_you_look.sql). */
import { PICK_MS } from '@/lib/rps';
import type { Direction } from '@/types/challenge';

export const DIRECTIONS: Direction[] = ['UP', 'LEFT', 'RIGHT', 'DOWN'];
export const directionName = (d: Direction) => d.toLowerCase();

export const LOOK_RULE = `You each get ${PICK_MS / 1000} seconds to pick, or you lose the round. If you both get a catch, or neither of you does, the round is played again.`;

/** One player pointing and the other looking. A round is two of these, one each way, unless someone misses a pick. */
export type LookTurn = {
  round: number;
  iPointed: boolean;
  /** null when that player ran out of time. */
  mine: Direction | null;
  theirs: Direction | null;
  /** The pointer pointed where the other player looked. */
  caught: boolean;
  roundOver: boolean;
  /** Whether I won the round, or null if this turn did not decide it. */
  won: boolean | null;
};

/** Practice only: scores a turn where both players picked. */
export function playTurn(turns: LookTurn[], iPoint: boolean, mine: Direction, theirs: Direction): LookTurn {
  const last = turns[turns.length - 1];
  const caught = mine === theirs;
  const first = last && !last.roundOver ? last : null;
  return {
    round: first ? first.round : (last?.round ?? 0) + 1, iPointed: iPoint, mine, theirs, caught, roundOver: !!first,
    won: !first || first.caught === caught ? null : caught === iPoint,
  };
}

/** What happened on a turn, such as "You made Sam look!" `me` is "You" or, on a shared phone, "Player 1". */
export function turnTitle({ iPointed, mine, theirs, caught }: LookTurn, me: string, friend: string): string {
  if (!mine && !theirs) return 'Nobody picked in time';
  if (!mine || !theirs) return `${mine ? friend : me} did not pick in time`;
  const [pointer, looker] = iPointed ? [me, friend] : [friend, me];
  if (!caught) return `${looker} looked away`;
  return `${pointer} made ${looker === 'You' ? 'you' : looker} look!`;
}

/** What the turn did to the round. */
export function roundNews(turn: LookTurn, me: string, friend: string): string {
  if (turn.won !== null) return `${turn.won ? me : friend} won the round.`;
  if (!turn.roundOver) return `Now ${turn.iPointed ? friend : me === 'You' ? 'you' : me} ${!turn.iPointed && me === 'You' ? 'point' : 'points'}.`;
  return turn.caught ? 'You both got a catch, so the round is played again.' : 'Neither of you got a catch, so the round is played again.';
}

/** What is at stake on the second turn of a round, or nothing on the first. */
export function roundSoFar(last: LookTurn | undefined, me: string, friend: string): string {
  if (!last || last.roundOver) return '';
  const [first, second] = last.iPointed ? [me, friend] : [friend, me];
  const verb = (name: string, you: string, they: string) => `${name} ${name === 'You' ? you : they}`;
  return last.caught ? `${verb(first, 'have', 'has')} a catch. ${verb(second, 'need', 'needs')} one too, or ${first === 'You' ? 'you win' : `${first} wins`} the round.`
    : `No catch yet. If ${second === 'You' ? 'you get' : `${second} gets`} one now, ${second === 'You' ? 'you win' : 'they win'} the round.`;
}

/** Why a round was won. `last` is the turn that decided it. */
export function wonBecause({ mine, theirs, won }: LookTurn, friend: string): string {
  if (!mine && theirs) return 'You did not pick in time.';
  if (!theirs && mine) return `${friend} did not pick in time.`;
  return won ? `You got a catch and ${friend} did not.` : `${friend} got a catch and you did not.`;
}

/** The turns of a match, grouped into rounds. */
export const byRound = (turns: LookTurn[]): LookTurn[][] =>
  turns.reduce<LookTurn[][]>((rounds, t) => {
    if (rounds[t.round - 1]) rounds[t.round - 1].push(t); else rounds.push([t]);
    return rounds;
  }, []);
