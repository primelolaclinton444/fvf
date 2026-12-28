'use client';
import Link from 'next/link';
import { notFound, useParams } from 'next/navigation';
import { Screen } from '@/components/ui/Screen';
import { useWallet } from '@/contexts/WalletContext';
import { coins } from '@/lib/format';
import { gameBySlug } from '@/lib/games';

const card = 'block rounded-2xl bg-ground p-[18px] text-ink';
const soon = 'rounded-md bg-ink px-2.5 py-1 text-[13px] font-extrabold text-ground';

export default function GamePage() {
  const { game: slug } = useParams<{ game: string }>();
  const { balance } = useWallet();
  const game = gameBySlug(slug);
  if (!game) notFound();

  return (
    <Screen back="/">
      <h1 className="title">{game.name}</h1>
      {game.tagline && <p className="text-xl font-extrabold">{game.tagline}</p>}
      <p className="text-quiet">{game.how}</p>
      {game.rule && <p className="text-quiet">{game.rule}</p>}
      <h2 className="mt-1 text-lg font-extrabold">How do you want to play?</h2>

      <Link href={`/game/${game.slug}/practice`} className={`mode-practice ${card}`}>
        <span className="block text-[22px] font-black">Practice</span>
        <span className="block">{game.live ? 'Play the computer, or a friend on the same phone.' : 'Play a fresh board alone and try to beat your best time.'}</span>
        <span className="mt-2 block font-bold">Free. No account needed.</span>
      </Link>

      <Link href={`/challenge/create/${game.slug}`} className={`mode-coins ${card}`}>
        <span className="block text-[22px] font-black">Coins</span>
        <span className="block">Challenge a friend for play coins. The winner takes the pot.</span>
        <span className="mt-2 block font-bold">{balance === null ? 'New players start with 1,000 coins.' : `You have ${coins(balance)}.`}</span>
      </Link>

      <Link href={`/game/${game.slug}/live`} className={`mode-live ${card}`}>
        <span className="flex items-center justify-between"><span className="text-[22px] font-black">Live</span><span className={soon}>COMING SOON</span></span>
        <span className="block">Challenge a friend for real money, held by a smart contract.</span>
      </Link>
    </Screen>
  );
}
