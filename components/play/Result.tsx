import Link from 'next/link';
import { Rows } from '@/components/ui/Screen';
import { Board } from '@/components/play/Connect4';
import { coins, runTime } from '@/lib/format';
import { gameByType } from '@/lib/games';
import type { MatchView } from '@/types/challenge';

function describe(m: MatchView, friend: string): [title: string, text: string] {
  const c4 = m.gameType === 'CONNECT4';
  switch (m.result) {
    case 'CANCELLED': return ['Challenge cancelled', 'Your coins are back in your balance.'];
    case 'REFUND': return ['Nobody accepted in time', 'Your coins are back in your balance.'];
    case 'NO_SHOW_REFUND': return ['The match did not start', 'You both have your coins back.'];
    case 'DRAW': return ['Draw', c4 ? 'Nobody got four in a row.' : 'You finished in exactly the same time.'];
    case 'FORFEIT':
      if (m.won) return ['You won', c4 ? `${friend} ran out of time.` : `${friend} did not finish their run.`];
      return [`${friend} won`, c4 ? 'Your clock ran out.' : 'You did not finish your run in time.'];
  }
  if (c4) return m.won ? ['You won', `Four in a row against ${friend}.`] : [`${friend} won`, `${friend} got four in a row.`];
  const gap = runTime(Math.abs((m.myMs ?? 0) - (m.friendMs ?? 0)));
  return m.won ? ['You won', `You were ${gap} faster.`] : [`${friend} won`, `${friend} was ${gap} faster.`];
}

export function Result({ match: m }: { match: MatchView }) {
  const friend = m.friendName ?? 'Your friend';
  const [title, text] = describe(m, friend);
  const paid = m.result === 'WIN' || m.result === 'FORFEIT';
  const prize = m.payout?.winnerAmount ?? 0;
  const played = paid || m.result === 'DRAW';
  const game = gameByType(m.gameType);

  return (
    <>
      <h1 className="title text-[48px]">{title}</h1>
      <p className="text-lg">{text}</p>
      {m.board && played && <Board board={m.board} me={m.isCreator ? 1 : 2} />}
      {m.myMs !== null && m.friendMs !== null && (
        <div className="grid grid-cols-2 gap-2.5">
          {[['You', m.myMs], [friend, m.friendMs]].map(([name, ms], i) => (
            <div key={i} className="panel"><div className="break-words">{name}</div><div className="text-[28px] font-black tabular-nums">{runTime(ms as number)}</div></div>
          ))}
        </div>
      )}
      <Rows rows={!paid ? [['Your stake', 'Returned in full']]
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
  return <Link href={`${createPath}?rematch=${m.code}&stake=${m.stake}`} className="btn">Rematch</Link>;
}
