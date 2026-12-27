import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Screen } from '@/components/ui/Screen';
import { gameBySlug } from '@/lib/games';

/** Placeholder for the modes that are not built yet. */
export default function ComingSoonPage({ params }: { params: { game: string; mode: string } }) {
  const game = gameBySlug(params.game);
  const { mode } = params;
  if (!game || (mode !== 'practice' && mode !== 'live')) notFound();

  const text = mode === 'live'
    ? 'Soon you will be able to challenge a friend for real money, with a smart contract holding both stakes.'
    : game.type === 'CONNECT4'
      ? 'Soon you will be able to play the computer, or a friend on the same phone, with nothing at stake.'
      : 'Soon you will be able to play alone on a fresh board and try to beat your best time.';

  return (
    <Screen mode={mode} back={`/game/${game.slug}`} backLabel={game.name}>
      <h1 className="title">{mode === 'live' ? 'Live' : 'Practice'} is coming soon</h1>
      <p className="text-lg">{text}</p>
      <Link href={`/challenge/create/${game.slug}`} className="btn">Play {game.name} for coins</Link>
    </Screen>
  );
}
