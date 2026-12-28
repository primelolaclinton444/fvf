import type { ChessEnd } from '@/lib/chess';
import type { LookTurn } from '@/lib/look';
import type { Round } from '@/lib/rps';

export type GameType =
  | 'SCOUT' | 'DOWN' | 'UP' | 'DOWN50' | 'UP50' | 'MATH' | 'SUMMER_TIME' | 'MINUS_MADNESS' | 'SUDOKU' | 'SLIDER' | 'SLIDER_SHUFFLE'
  | 'HANOI' | 'HANOI_SHUFFLE' | 'LINK'
  | 'CONNECT4' | 'CHESS' | 'RPS' | 'LOOK';
export type RpsPick = 'ROCK' | 'PAPER' | 'SCISSORS';
export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
export type Level = 'EASY' | 'MEDIUM' | 'HARD';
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
  /** Chess only: seconds for each move, or for each player's whole game. */
  moveSeconds: number | null;
  clockSeconds: number | null;
  incrementSeconds: number;
  /** Sliders only: 3, 4 or 6. */
  boardSize?: number | null;
  /** Sudoku, Tower of Hanoi and Link Up only. */
  level?: Level | null;
  /** Rock Paper Scissors and Made You Look only: rounds to win. */
  winsNeeded?: number | null;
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
  /** Wrong answers in the math games. The times above already include the penalty. */
  myMistakes?: number | null;
  friendMistakes?: number | null;
  /** Sliders only: 3, 4 or 6, and the pattern to reach. */
  boardSize?: number | null;
  /** Sudoku, Tower of Hanoi and Link Up only. */
  level?: Level | null;
  target?: number[] | null;
  /** Rock Paper Scissors and Made You Look only: rounds to win. */
  winsNeeded?: number | null;
  myReady: boolean;
  friendReady: boolean;
  myTurn: boolean | null;
  turnNumber: number;
  board: number[] | null;
  lastCol: number | null;
  /** Chess only: seconds for each move, or for each player's whole game. */
  moveSeconds: number | null;
  clockSeconds: number | null;
  incrementSeconds: number;
  chess: ChessView | null;
  rps?: RpsView | null;
  look?: LookView | null;
  settled: boolean;
  result: ResultType | null;
  won: boolean;
  /** `drawAmount` is what each player got back, when a draw cost a fee. */
  payout: { pot: number; winnerAmount: number; drawAmount?: number | null } | null;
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
  /** Whole-game clocks only: time left when that side last moved. */
  whiteMs: number | null;
  blackMs: number | null;
  /** An open draw offer. */
  drawOffer: 'mine' | 'theirs' | null;
  canOfferDraw: boolean;
};

export type RpsView = {
  myScore: number;
  friendScore: number;
  /** This round. A friend's pick is not sent until both are in. */
  myPick: RpsPick | null;
  friendPicked: boolean;
  /** Rounds that are over, oldest first. */
  rounds: Round[];
};

export type LookView = {
  myScore: number;
  friendScore: number;
  /** This turn. A friend's pick is not sent until both are in. */
  myPick: Direction | null;
  friendPicked: boolean;
  /** Whether I point this turn, or look. null until the match starts. */
  iPoint: boolean | null;
  /** Counts replayed rounds too. */
  round: number;
  /** Turns that are over, oldest first. */
  turns: LookTurn[];
};

/** `my_matches`: an unfinished match on the home screen. */
export type MatchSummary = {
  code: string;
  gameType: GameType;
  boardSize?: number | null;
  /** Sudoku, Tower of Hanoi and Link Up only. */
  level?: Level | null;
  /** Rock Paper Scissors and Made You Look only: rounds to win. */
  winsNeeded?: number | null;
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
