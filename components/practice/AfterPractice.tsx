import Link from 'next/link';
import { gameByType } from '@/lib/games';
import type { GameType } from '@/types/challenge';

/** Where to go after a practice game: again, then a coin challenge. Never real money. */
/** `options` carries a slider size or Sudoku level to the challenge page. */
export function AfterPractice({ type, options, invite, onAgain, children }: {
  type: GameType; options?: string; invite: string | null; onAgain: () => void; children?: React.ReactNode;
}) {
  return (
    <>
      <button className="btn" onClick={onAgain}>Play again</button>
      <Link href={invite ? `/challenge/join/${invite}` : `/challenge/create/${gameByType(type).slug}${options ?? ''}`}
        className="mode-coins flex min-h-[56px] items-center justify-center rounded-xl bg-ground px-4 text-lg font-extrabold text-ink">
        {invite ? 'Back to your invite' : 'Challenge a friend for coins'}
      </Link>
      {children}
      <Link href="/" className="btn-plain">Try another game</Link>
    </>
  );
}
