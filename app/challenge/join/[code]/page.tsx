'use client';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useWallet } from '@/contexts/WalletContext';
import { ErrorNote, Rows, Screen } from '@/components/ui/Screen';
import { acceptChallenge, getInvite } from '@/services/challenge.service';
import { speedOf, speedRule } from '@/lib/chess-speed';
import { chessDrawReturn, potFor } from '@/lib/fees';
import { coins, timeLeft } from '@/lib/format';
import { gameByType, matchName } from '@/lib/games';
import { loginPath } from '@/lib/paths';
import { PICK_RULE, winsRule } from '@/lib/rps';
import { isMath } from '@/lib/runs';
import type { Invite } from '@/types/challenge';

const CLOSED: Partial<Record<Invite['state'], [title: string, text: string]>> = {
  TAKEN: ['This challenge is taken', 'Someone else has already accepted it. Ask your friend for a new one.'],
  CLOSED: ['This challenge has closed', 'It ran out of time or was cancelled. Ask your friend for a new one.'],
  NOT_READY: ['Nearly ready', 'Your friend is still playing their run. Try this link again in a minute.'],
};

export default function JoinPage() {
  const code = useParams<{ code: string }>().code.toUpperCase();
  const { authed, uid, loading } = useAuth();
  const { balance, refresh } = useWallet();
  const router = useRouter();
  const [invite, setInvite] = useState<Invite | null | undefined>();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setInvite(await getInvite(code)); setErr(''); }
    catch (e) { setErr((e as Error).message); }
  }, [code]);

  useEffect(() => { if (!loading) void load(); }, [load, loading, uid]);
  useEffect(() => { if (invite?.state === 'YOURS') router.replace(`/challenge/play/${code}`); }, [invite, code, router]);

  if (!invite || invite.state === 'YOURS') {
    return (
      <Screen mode="coins" back="/">
        {err ? <><ErrorNote>{err}</ErrorNote><button className="btn" onClick={load}>Try again</button></>
          : invite === null ? <><h1 className="title">We could not find that challenge</h1><p>Check the link or code, or ask your friend to send it again.</p></>
          : <p className="text-lg font-bold">Opening your invite…</p>}
      </Screen>
    );
  }

  const game = gameByType(invite.gameType);
  const closed = CLOSED[invite.state];
  if (closed) {
    return (
      <Screen mode="coins" back="/">
        <h1 className="title">{closed[0]}</h1>
        <p className="text-lg">{closed[1]}</p>
        {invite.state === 'NOT_READY' && <button className="btn" onClick={load}>Check again</button>}
      </Screen>
    );
  }

  const { fee, prize } = potFor(invite.stake);
  const speed = speedOf(invite);
  const short = balance !== null && balance < invite.stake;

  const accept = async () => {
    if (!authed) { router.push(loginPath(`/challenge/join/${code}`)); return; }
    setErr(''); setBusy(true);
    try {
      await acceptChallenge(code);
      void refresh();
      router.replace(`/challenge/play/${code}`);
    } catch (e) {
      await load();
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Screen mode="coins" back="/">
      <h1 className="title">{invite.creatorName} challenged you to {matchName(invite)}</h1>
      <p className="text-[17px]">
        {game.how} {game.rule && `${game.rule} `}{speed ? `You play live. ${speedRule(speed)} If your clock runs out, you lose.`
          : invite.winsNeeded ? `You play live. ${winsRule(invite.winsNeeded)} ${PICK_RULE}`
          : game.live ? 'You play live, with 30 seconds for each turn.'
          : `${invite.creatorName} has already played. You get ${invite.gameType === 'SLIDER_SHUFFLE' ? 'the same shuffled target, the same starting board' : isMath(invite.gameType) ? 'the same 20 questions, in the same order,' : 'exactly the same board'} and one run.`}
      </p>
      <Rows rows={[
        ['You put in', coins(invite.stake)],
        ['Fee, 10% of the pot', coins(fee)],
        ['If you win, you get', coins(prize), true],
      ]} />
      {speed && <p className="text-[15px]">If it is a draw, you each get {coins(chessDrawReturn(invite.stake))} back, after the 10% fee.</p>}
      <ErrorNote>{err}</ErrorNote>
      {short ? (
        <>
          <p className="font-bold">You have {coins(balance)}. Add some free coins, then open this invite again.</p>
          <Link href="/balances" className="btn">Add free coins</Link>
        </>
      ) : (
        <button className="btn" onClick={accept} disabled={busy || loading}>
          {busy ? 'Locking…' : authed ? `Accept with ${coins(invite.stake)}` : 'Log in to accept'}
        </button>
      )}
      <Link href={`/game/${game.slug}/practice?invite=${code}${invite.boardSize ? `&size=${invite.boardSize}` : ''}${invite.level ? `&level=${invite.level}` : ''}${invite.winsNeeded ? `&wins=${invite.winsNeeded}` : ''}`} className="mode-practice flex min-h-[56px] items-center justify-center rounded-xl bg-ground px-4 text-lg font-extrabold text-ink">
        Try a practice game first
      </Link>
      <p className="text-[15px]">This invite stays open for {timeLeft(invite.secondsLeft * 1000)}.</p>
    </Screen>
  );
}
