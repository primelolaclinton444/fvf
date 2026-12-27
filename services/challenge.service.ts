/**
 * Every action is a database function that checks the rules and moves the coins
 * in one step. See supabase/migrations/0009_coins_mode.sql.
 */
import { supabase } from '@/lib/supabase';
import { plainError } from '@/lib/errors';
import type { GameType, Invite, MatchSummary, MatchView, RunStart } from '@/types/challenge';

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(plainError(error.message));
  return data as T;
}

export const createChallenge = (game: GameType, stake: number, rematchOf?: string) =>
  call<string>('create_challenge', { p_game: game, p_stake: stake, p_rematch_of: rematchOf ?? null });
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

/** Asks the database to settle a match whose deadline has passed. Safe to repeat. */
export const settleIfLate = (code: string) => call<void>('adjudicate', { p_code: code });
