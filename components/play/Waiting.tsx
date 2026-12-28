'use client';
import { useState } from 'react';
import { ErrorNote } from '@/components/ui/Screen';
import { ShareLink } from '@/components/ui/ShareLink';
import { cancelChallenge, setReady } from '@/services/challenge.service';
import { speedName, speedOf, speedRule } from '@/lib/chess-speed';
import { coins, runTime, timeLeft } from '@/lib/format';
import { gameByType, matchName } from '@/lib/games';
import { PICK_RULE, winsRule } from '@/lib/rps';
import { isMath } from '@/lib/runs';
import type { MatchView } from '@/types/challenge';

/** Everything between locking a stake and the game: sharing, waiting and Ready. */
export function Waiting({ match, serverNow, sync }: { match: MatchView; serverNow: number; sync: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const { live } = gameByType(match.gameType);
  const game = matchName(match);
  const speed = speedOf(match);
  const friend = match.friendName ?? 'Your friend';

  const act = async (job: () => Promise<void>) => {
    setErr(''); setBusy(true);
    try { await job(); } catch (e) { setErr((e as Error).message); }
    await sync();
    setBusy(false);
  };

  if (match.status === 'AWAITING_OPPONENT') {
    return (
      <>
        <h1 className="title">{live ? (match.isRematch ? `Waiting for ${friend}` : 'Invite your friend') : `Your run is in: ${runTime(match.myMs ?? 0)}`}</h1>
        <p className="text-[17px]">
          {match.isRematch ? `${friend} will see your rematch when they open Play4Stakes. You can also send them the link.`
            : live ? 'Send the link and keep this page open. The match starts once you are both here and ready.'
            : `Now send the link. Your friend gets the same ${isMath(match.gameType) ? '20 questions, in the same order' : 'board'}. They only see your time after they finish.`}
        </p>
        {live && <Seats friend={match.isRematch ? friend : 'Friend'} mine="Here" theirs="Not here yet" />}
        <ShareLink code={match.code} message={`I challenged you to ${game}${speed ? ` (${speedName(speed)}${'moveSeconds' in speed ? ' per move' : ''})` : ''} for ${coins(match.stake)} on Play4Stakes.`} />
        <p className="text-[15px]">
          Your {coins(match.stake)} are locked. If nobody accepts within {timeLeft(match.expiresAt - serverNow)}, you get them all back.
        </p>
        <ErrorNote>{err}</ErrorNote>
        <button className="btn-plain" disabled={busy} onClick={() => act(() => cancelChallenge(match.code))}>Cancel and get my coins back</button>
      </>
    );
  }

  if (match.status === 'FULLY_FUNDED') {
    return (
      <>
        <h1 className="title">{match.myReady ? `Waiting for ${friend} to tap Ready` : `You and ${friend} are in`}</h1>
        <p className="text-[17px]">Both stakes are locked. The match starts when you have both tapped Ready.{speed && ` ${speedRule(speed)}`}{match.winsNeeded && ` ${winsRule(match.winsNeeded)} ${PICK_RULE}`}</p>
        <Seats friend={friend} mine={match.myReady ? 'Ready' : 'Not ready yet'} theirs={match.friendReady ? 'Ready' : 'Not ready yet'} />
        {!match.myReady && <button className="btn" disabled={busy} onClick={() => act(() => setReady(match.code))}>I&apos;m ready</button>}
        <ErrorNote>{err}</ErrorNote>
        <p className="text-[15px]">
          If you have not both tapped Ready in {timeLeft((match.readyDeadlineAt ?? serverNow) - serverNow)}, both stakes go back in full.
        </p>
      </>
    );
  }

  return (
    <>
      <h1 className="title">{friend} accepted</h1>
      <p className="text-[17px]">Your time is {runTime(match.myMs ?? 0)}. You will both see the result when {friend} finishes.</p>
      <p className="text-[15px]">If they do not finish within {timeLeft((match.matchDeadlineAt ?? serverNow) - serverNow)}, you win.</p>
    </>
  );
}

function Seats({ friend, mine, theirs }: { friend: string; mine: string; theirs: string }) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {[['You', mine], [friend, theirs]].map(([name, state], i) => (
        <div key={i} className="panel"><div className="break-words text-lg font-extrabold">{name}</div><div>{state}</div></div>
      ))}
    </div>
  );
}
