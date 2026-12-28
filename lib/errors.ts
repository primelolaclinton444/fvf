const MESSAGES: Record<string, string> = {
  NOT_AUTHENTICATED: 'Please log in first.',
  INSUFFICIENT_COINS: 'You do not have enough coins. Add some on your balances page.',
  TOP_UP_LIMIT: 'You already have plenty of coins.',
  INVALID_NAME: 'Choose a name of 1 to 20 letters.',
  INVALID_STAKE: 'Choose how many coins to stake.',
  RATE_LIMIT: 'That is a lot of matches at once. Wait a few minutes and try again.',
  REMATCH_EXISTS: 'Your friend already started a rematch.',
  CHALLENGE_NOT_FOUND: 'We could not find that challenge.',
  CHALLENGE_ALREADY_ACCEPTED: 'Someone has already accepted this challenge.',
  CHALLENGE_EXPIRED: 'Time ran out on this challenge.',
  CANNOT_ACCEPT_OWN_CHALLENGE: 'This is your own challenge. Send the link to a friend.',
  NOT_INVITED: 'This challenge is for someone else.',
  CREATOR_NOT_FINISHED: 'Your friend has not finished their run yet. Try again soon.',
  ALREADY_PLAYED: 'You have already played this one.',
  INVALID_RUN: 'That run was not complete, so it was not counted.',
  IMPLAUSIBLE_TIME: 'That run was too fast to be counted.',
  NOT_YOUR_TURN: 'It is not your turn.',
  OUT_OF_TIME: 'Your time ran out.',
  INVALID_SIZE: 'Choose a board size.',
  INVALID_LEVEL: 'Choose a level.',
  INVALID_SPEED: 'Choose a speed for the match.',
  INVALID_LENGTH: 'Choose how many rounds to play.',
  ROUND_OVER: 'That round is already over.',
  TURN_OVER: 'That turn is already over.',
  ALREADY_PICKED: 'You have already picked.',
  DRAW_OFFER_WAIT: 'You can offer another draw in a few moves.',
  INVALID_MOVE: 'That move is not allowed.',
  COLUMN_FULL: 'That column is full.',
  MATCH_NOT_ACTIVE: 'This match is over.',
};

/** Turns a database or network error into plain words. */
export function plainError(message: string): string {
  const code = Object.keys(MESSAGES).find(k => message.includes(k));
  if (code) return MESSAGES[code];
  if (/fetch|network/i.test(message)) return 'We could not connect. Check your internet and try again.';
  return 'Something went wrong. Please try again.';
}
