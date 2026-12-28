import type { ChessEnd } from '@/lib/chess';

export type GameType = 'SCOUT' | 'DOWN' | 'UP' | 'CONNECT4' | 'CHESS';
export type Mode = 'practice' | 'coins' | 'live';

export type ChallengeStatus =
  | 'AWAITING_OPPONENT'  // creator's stake is locked, nobody has accepted
  | 'FULLY_FUNDED'       // live games: both stakes locked, waiting for both to tap Ready
  | 'MATCH_ACTIVE'       // game on
  | 'SETTLED'            // winner paid, or draw returned
  | 'CREATOR_REFUNDED'   // cancelled, or nobody accepted in time
  | 'BOTH_REFUNDED';     // the match never started

export type ResultType = 'WIN' | 'FORFEIT' | 'DRAW' | 'REFUND' | 'CANCELLED' | 'NO_SHOW_REFUND';

/** `get_invite`: what anyone with the link can see. */
export type Invite = {
  code: string;
  gameType: GameType;
  stake: number;
  /** Chess only: seconds allowed for each move. */
  moveSeconds: number | null;
  creatorName: string;
  secondsLeft: number;
  state: 'OPEN' | 'YOURS' | 'TAKEN' | 'CLOSED' | 'NOT_READY';
};

/** `match_view`: one player's view of their match. Times are epoch milliseconds. */
export type MatchView = {
  code: string;
  gameType: GameType;
  stake: number;
  status: ChallengeStatus;
  isCreator: boolean;
  isRematch: boolean;
  friendName: string | null;
  serverNow: number;
  expiresAt: number;
  readyDeadlineAt: number | null;
  turnDeadlineAt: number | null;
  matchDeadlineAt: number | null;
  myDone: boolean;
  myStarted: boolean;
  myMs: number | null;
  friendMs: number | null;
  myReady: boolean;
  friendReady: boolean;
  myTurn: boolean | null;
  turnNumber: number;
  board: number[] | null;
  lastCol: number | null;
  /** Chess only: seconds allowed for each move. */
  moveSeconds: number | null;
  chess: ChessView | null;
  settled: boolean;
  result: ResultType | null;
  won: boolean;
  payout: { pot: number; winnerAmount: number } | null;
  rematch: { code: string; mine: boolean; open: boolean; stake: number } | null;
};

export type ChessView = {
  board: string;
  castling: string;
  ep: number | null;
  /** null until the match starts. */
  iAmWhite: boolean | null;
  last: [from: number, to: number] | null;
  /** null while playing, or when a clock ran out. */
  endedBy: ChessEnd | null;
};

/** `my_matches`: an unfinished match on the home screen. */
export type MatchSummary = {
  code: string;
  gameType: GameType;
  stake: number;
  status: ChallengeStatus;
  isCreator: boolean;
  invited: boolean;
  friendName: string | null;
  myDone: boolean;
  myReady: boolean;
  myTurn: boolean | null;
  lapsed: boolean | null;
};

export type RunStart = { grid: number[]; targets: number[] | null; elapsedMs: number };
