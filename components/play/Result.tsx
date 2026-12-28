import Link from 'next/link';
import { Rows } from '@/components/ui/Screen';
import { Board } from '@/components/play/Connect4';
import { LookReveal, LookRounds } from '@/components/play/LookTable';
import { Reveal, RoundList } from '@/components/play/RpsTable';
import { ChessBoard } from '@/components/play/ChessBoard';
import { DRAWS } from '@/lib/chess';
import { speedOf, speedParam } from '@/lib/chess-speed';
import { coins, runTime } from '@/lib/format';
import { gameByType } from '@/lib/games';
import { wonBecause } from '@/lib/look';
import { reason } from '@/lib/rps';
import { WRONG_ANSWER_MS } from '@/lib/runs';
import type { MatchView } from '@/types/challenge';

function describe(m: MatchView, friend: string): [title: string, text: string] {
  const { live } = gameByType(m.gameType);
  switch (m.result) {
    case 'CANCELLED': return ['Challenge cancelled', 'Your coins are back in your balance.'];
    case 'REFUND': return ['Nobody accepted in time', 'Your coins are back in your balance.'];
    case 'NO_SHOW_REFUND': return ['The match did not start', 'You both have your coins back.'];
    case 'DRAW':
      if (m.rps) return ['No winner', 'Neither of you picked for two rounds in a row, so you both have your coins back.'];
      if (m.look) return ['No winner', 'Neither of you picked for two turns in a row, so you both have your coins back.'];
      return ['Draw', m.chess ? DRAWS[m.chess.endedBy!] ?? '' : live ? 'Nobody got four in a row.' : 'You finished in exactly the same time.'];
    case 'FORFEIT':
      if (m.rps || m.look) break;
      if (m.won) return ['You won', live ? `${friend} ran out of time.` : `${friend} did not finish their run.`];
      return [`${friend} won`, live ? 'Your clock ran out.' : 'You did not finish your run in time.'];
  }
  if (m.chess) {
    const resigned = m.chess.endedBy === 'RESIGNED';
    return m.won ? ['You won', resigned ? `${friend} resigned.` : `Checkmate against ${friend}.`]
      : [`${friend} won`, resigned ? 'You resigned.' : `${friend} got checkmate.`];
  }
  const scored = m.rps ?? m.look;
  if (scored) {
    const { myScore, friendScore } = scored;
    const why = m.rps ? reason(m.rps.rounds[m.rps.rounds.length - 1], friend) : wonBecause(m.look!.turns[m.look!.turns.length - 1], friend);
    return [m.won ? 'You won' : `${friend} won`,
      m.winsNeeded === 1 ? why : `${m.won ? `${myScore} to ${friendScore}` : `${friendScore} to ${myScore}`}. In the last round: ${why}`];
  }
  if (live) return m.won ? ['You won', `Four in a row against ${friend}.`] : [`${friend} won`, `${friend} got four in a row.`];
  const gap = runTime(Math.abs((m.myMs ?? 0) - (m.friendMs ?? 0)));
  return m.won ? ['You won', `You were ${gap} faster.`] : [`${friend} won`, `${friend} was ${gap} faster.`];
}

export function Result({ match: m }: { match: MatchView }) {
  const friend = m.friendName ?? 'Your friend';
  const [title, text] = describe(m, friend);
  const paid = m.result === 'WIN' || m.result === 'FORFEIT';
  const prize = m.payout?.winnerAmount ?? 0;
  const played = paid || m.result === 'DRAW';
  const drawn = m.payout?.drawAmount;
  const game = gameByType(m.gameType);
  // The turn number stays on the last move played, so checkmate falls on the other side.
  const whiteToMove = (m.turnNumber % 2 === 1) !== (m.chess?.endedBy === 'CHECKMATE');

  const turns = m.look?.turns ?? [];
  const end = turns[turns.length - 1];
  // The turn that explains the result: a missed pick, or else the one catch of the last round.
  const decider = end && (!end.mine || !end.theirs) ? end : turns.find(t => t.caught && t.round === end.round);

  return (
    <>
      <h1 className="title text-[48px]">{title}</h1>
      <p className="text-lg">{text}</p>
      {m.board && played && <Board board={m.board} me={m.isCreator ? 1 : 2} />}
      {m.chess && played && <ChessBoard position={{ ...m.chess, white: whiteToMove }} facing={m.chess.iAmWhite ?? true} last={m.chess.last} />}
      {m.rps && paid && <Reveal round={m.rps.rounds[m.rps.rounds.length - 1]} names={['You', friend]} />}
      {m.rps && played && m.rps.rounds.length > 1 && <RoundList rounds={m.rps.rounds} names={['You', friend]} />}
      {decider && paid && <LookReveal turn={decider} names={['You', friend]} />}
      {turns.length > 0 && played && <LookRounds turns={turns} names={['You', friend]} />}
      {m.myMs !== null && m.friendMs !== null && (
        <div className="grid grid-cols-2 gap-2.5">
          {[['You', m.myMs, m.myMistakes], [friend, m.friendMs, m.friendMistakes]].map(([name, ms, wrong], i) => (
            <div key={i} className="panel"><div className="break-words">{name}</div><div className="text-[28px] font-black tabular-nums">{runTime(ms as number)}</div>{!!wrong && <div className="text-[15px]">{wrong} wrong, {(wrong as number) * WRONG_ANSWER_MS / 1000}s added</div>}</div>
          ))}
        </div>
      )}
      <Rows rows={drawn ? [
          ['Your stake', coins(m.stake)],
          ['Fee', coins(m.stake - drawn)],
          ['You get back', coins(drawn), true],
        ]
        : !paid ? [['Your stake', 'Returned in full']]
        : m.won ? [
            ['Pot', coins(m.payout!.pot)],
            ['Fee', coins(m.payout!.pot - prize)],
            ['You receive', coins(prize), true],
            ['That is up by', coins(prize - m.stake)],
          ]
        : [['Your stake', `${coins(m.stake)} lost`], [`${friend} received`, coins(prize)]]} />
      <NextMatch match={m} friend={friend} played={played || m.result === 'NO_SHOW_REFUND'} createPath={`/challenge/create/${game.slug}`} />
      <Link href="/" className="btn-plain">Back to games</Link>
    </>
  );
}

function NextMatch({ match: m, friend, played, createPath }: { match: MatchView; friend: string; played: boolean; createPath: string }) {
  if (!played) return <Link href={createPath} className="btn">Start a new challenge</Link>;
  if (m.rematch?.mine) return <Link href={`/challenge/play/${m.rematch.code}`} className="btn">Go to your rematch</Link>;
  if (m.rematch?.open) return <Link href={`/challenge/join/${m.rematch.code}`} className="btn">{friend} wants a rematch for {coins(m.rematch.stake)}</Link>;
  if (m.rematch) return <p className="panel text-center font-bold">{friend} is playing their rematch run. You can accept when they finish.</p>;
  const speed = speedOf(m);
  return <Link href={`${createPath}?rematch=${m.code}&stake=${m.stake}${speed ? `&speed=${speedParam(speed)}` : ''}${m.boardSize ? `&size=${m.boardSize}` : ''}${m.level ? `&level=${m.level}` : ''}${m.winsNeeded ? `&wins=${m.winsNeeded}` : ''}`} className="btn">Rematch</Link>;
}
