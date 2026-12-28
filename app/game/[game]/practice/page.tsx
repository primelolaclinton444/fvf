import { notFound } from 'next/navigation';
import { Screen } from '@/components/ui/Screen';
import { PracticeConnect4 } from '@/components/practice/PracticeConnect4';
import { PracticeRun } from '@/components/practice/PracticeRun';
import { gameBySlug } from '@/lib/games';
import { inviteCode } from '@/lib/paths';

/** Solo play. Nothing here touches coins or needs an account. */
export default function PracticePage({ params, searchParams }: {
  params: { game: string }; searchParams: { invite?: string | string[] };
}) {
  const game = gameBySlug(params.game);
  if (!game) notFound();
  // Set when someone warms up before accepting a challenge.
  const invite = typeof searchParams.invite === 'string' ? inviteCode(searchParams.invite) : null;

  return (
    <Screen mode="practice" back={invite ? `/challenge/join/${invite}` : `/game/${game.slug}`} backLabel={invite ? 'Your invite' : game.name}>
      {game.type === 'CONNECT4' ? <PracticeConnect4 invite={invite} /> : <PracticeRun type={game.type} invite={invite} />}
    </Screen>
  );
}
