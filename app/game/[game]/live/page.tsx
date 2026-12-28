import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Screen } from '@/components/ui/Screen';
import { gameBySlug } from '@/lib/games';

/** Placeholder until Live is built. */
export default function LivePage({ params }: { params: { game: string } }) {
  const game = gameBySlug(params.game);
  if (!game) notFound();

  return (
    <Screen mode="live" back={`/game/${game.slug}`} backLabel={game.name}>
      <h1 className="title">Live is coming soon</h1>
      <p className="text-lg">Soon you will be able to challenge a friend for real money, with a smart contract holding both stakes.</p>
      <Link href={`/challenge/create/${game.slug}`} className="btn">Play {game.name} for coins</Link>
    </Screen>
  );
}
