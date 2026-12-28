'use client';
import Link from 'next/link';
import { notFound, useParams, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useWallet } from '@/contexts/WalletContext';
import { ErrorNote, Rows, Screen } from '@/components/ui/Screen';
import { createChallenge } from '@/services/challenge.service';
import { potFor } from '@/lib/fees';
import { coins } from '@/lib/format';
import { gameBySlug } from '@/lib/games';
import { loginPath } from '@/lib/paths';

const AMOUNTS = [25, 50, 100, 250];
const MOVE_SECONDS = [5, 10, 30];

export default function CreatePage() {
  const { game: slug } = useParams<{ game: string }>();
  const params = useSearchParams();
  const { authed } = useAuth();
  const { balance, refresh } = useWallet();
  const router = useRouter();
  const rematchOf = params.get('rematch') ?? undefined;
  const [stake, setStake] = useState(() => AMOUNTS.find(a => a === Number(params.get('stake'))) ?? 50);
  const [seconds, setSeconds] = useState(() => MOVE_SECONDS.find(s => s === Number(params.get('seconds'))) ?? 10);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const game = gameBySlug(slug);
  if (!game) notFound();

  const { fee, prize } = potFor(stake);
  const short = balance !== null && stake > balance;
  const chess = game.type === 'CHESS';

  const lock = async () => {
    if (!authed) { router.push(loginPath(`/challenge/create/${game.slug}`)); return; }
    setErr(''); setBusy(true);
    try {
      const code = await createChallenge(game.type, stake, rematchOf, chess ? seconds : undefined);
      void refresh();
      router.replace(`/challenge/play/${code}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Screen mode="coins" back={rematchOf ? `/challenge/play/${rematchOf}` : `/game/${game.slug}`} backLabel="Back">
      <h1 className="title">How much is this {game.name} {rematchOf ? 'rematch' : 'match'} worth?</h1>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="Stake in coins">
        {AMOUNTS.map(a => (
          <button key={a} onClick={() => setStake(a)} aria-pressed={a === stake}
            className={`min-h-[60px] rounded-xl border-2 border-ink text-xl font-black ${a === stake ? 'bg-ink text-ground' : ''}`}>{a}</button>
        ))}
      </div>
      {chess && (
        <>
          <h2 className="text-lg font-extrabold">Time for each move</h2>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Time for each move">
            {MOVE_SECONDS.map(s => (
              <button key={s} onClick={() => setSeconds(s)} aria-pressed={s === seconds}
                className={`min-h-[60px] rounded-xl border-2 border-ink text-xl font-black ${s === seconds ? 'bg-ink text-ground' : ''}`}>{s} sec</button>
            ))}
          </div>
          <p className="text-[15px]">The clock restarts on every move. If yours runs out, you lose.</p>
        </>
      )}
      <Rows rows={[
        ['You put in', coins(stake)],
        ['Your friend puts in', coins(stake)],
        ['Fee, 10% of the pot', coins(fee)],
        ['Winner gets', coins(prize), true],
      ]} />
      <p className="text-[15px]">If nobody accepts, or it is a draw, you get your full stake back.</p>
      <ErrorNote>{err}</ErrorNote>
      {short ? (
        <>
          <p className="font-bold">You have {coins(balance)}, which is not enough for this stake.</p>
          <Link href="/balances" className="btn">Add free coins</Link>
        </>
      ) : (
        <button className="btn" onClick={lock} disabled={busy}>{busy ? 'Locking…' : authed ? `Lock ${coins(stake)}` : 'Log in to play'}</button>
      )}
      <p className="text-center text-[15px]">{game.live ? 'Next, you invite your friend.' : 'Next, you play your run, then invite your friend.'}</p>
    </Screen>
  );
}
