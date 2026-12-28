/**
 * Every action is a database function that checks the rules and moves the coins
 * in one step. See 0009, 0011, 0013, 0014, 0015 and 0016 in supabase/migrations.
 */
import { supabase } from '@/lib/supabase';
import { plainError } from '@/lib/errors';
import type { Move } from '@/lib/chess';
import type { Speed } from '@/lib/chess-speed';
import type { Direction, GameType, Invite, Level, MatchSummary, MatchView, RpsPick, RunStart } from '@/types/challenge';

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(plainError(error.message));
  return data as T;
}

export const createChallenge = (game: GameType, stake: number, rematchOf?: string, { speed, boardSize, level, wins }: { speed?: Speed; boardSize?: number; level?: Level; wins?: number } = {}) =>
  call<string>('create_challenge', {
    p_game: game, p_stake: stake, p_rematch_of: rematchOf ?? null,
    ...(boardSize ? { p_board_size: boardSize } : {}),
    ...(level ? { p_level: level } : {}),
    ...(wins ? { p_wins: wins } : {}),
    ...(!speed ? {} : 'moveSeconds' in speed ? { p_move_seconds: speed.moveSeconds }
      : { p_clock_seconds: speed.clockSeconds, p_increment_seconds: speed.incrementSeconds }),
  });
export const cancelChallenge = (code: string) => call<void>('cancel_challenge', { p_code: code });
export const getInvite = (code: string) => call<Invite | null>('get_invite', { p_code: code });
export const acceptChallenge = (code: string) => call<void>('accept_challenge', { p_code: code });

export const getMatch = (code: string) => call<MatchView | null>('match_view', { p_code: code });
export const listMyMatches = () => call<MatchSummary[]>('my_matches');

export const startRun = (code: string) => call<RunStart>('start_run', { p_code: code });
export const finishRun = (code: string, taps: number[], ms: number) =>
  call<number>('finish_run', { p_code: code, p_taps: taps, p_client_ms: ms });

export const setReady = (code: string) => call<void>('set_ready', { p_code: code });
export const playConnect4 = (code: string, col: number) =>
  call<void>('play_connect4', { p_code: code, p_col: col });
export const playChess = (code: string, { from, to, promotion = 'q' }: Move) =>
  call<void>('play_chess', { p_code: code, p_from: from, p_to: to, p_promotion: promotion });
export const resignChess = (code: string) => call<void>('resign_chess', { p_code: code });
/** Also agrees to an offer your friend has made. */
export const offerDraw = (code: string) => call<void>('offer_draw', { p_code: code });
export const declineDraw = (code: string) => call<void>('decline_draw', { p_code: code });
export const playRps = (code: string, round: number, pick: RpsPick) =>
  call<void>('play_rps', { p_code: code, p_round: round, p_pick: pick });
export const playLook = (code: string, turn: number, pick: Direction) =>
  call<void>('play_look', { p_code: code, p_turn: turn, p_pick: pick });

/** Asks the database to settle a match whose deadline has passed. Safe to repeat. */
export const settleIfLate = (code: string) => call<void>('adjudicate', { p_code: code });
