import { notFound } from 'next/navigation';
import { Screen } from '@/components/ui/Screen';
import { PracticeChess } from '@/components/practice/PracticeChess';
import { PracticeConnect4 } from '@/components/practice/PracticeConnect4';
import { PracticeRun } from '@/components/practice/PracticeRun';
import { gameBySlug } from '@/lib/games';
import { inviteCode } from '@/lib/paths';
import { levelFromParam, sizeFromParam } from '@/lib/runs';

/** Solo play. Nothing here touches coins or needs an account. */
export default function PracticePage({ params, searchParams }: {
  params: { game: string }; searchParams: { invite?: string | string[]; size?: string | string[]; level?: string | string[] };
}) {
  const game = gameBySlug(params.game);
  if (!game) notFound();
  // Set when someone warms up before accepting a challenge.
  const invite = typeof searchParams.invite === 'string' ? inviteCode(searchParams.invite) : null;

  return (
    <Screen mode="practice" back={invite ? `/challenge/join/${invite}` : `/game/${game.slug}`} backLabel={invite ? 'Your invite' : game.name}>
      {game.type === 'CONNECT4' ? <PracticeConnect4 invite={invite} />
        : game.type === 'CHESS' ? <PracticeChess invite={invite} />
        : <PracticeRun type={game.type} invite={invite} 
            startSize={sizeFromParam(String(searchParams.size))} startLevel={levelFromParam(String(searchParams.level))} />}
    </Screen>
  );
}
