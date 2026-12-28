'use client';
import { useState } from 'react';
import { DirectionPad, LookReveal } from '@/components/play/LookTable';
import { Scores } from '@/components/play/RpsTable';
import { ErrorNote } from '@/components/ui/Screen';
import { playLook } from '@/services/challenge.service';
import { potFor } from '@/lib/fees';
import { coins } from '@/lib/format';
import { directionName, LOOK_RULE, roundNews, roundSoFar, turnTitle } from '@/lib/look';
import { PICK_MS, winsRule } from '@/lib/rps';
import type { Direction, LookView, MatchView } from '@/types/challenge';

export function Look({ match, look, serverNow, sync }: {
  match: MatchView; look: LookView; serverNow: number; sync: () => Promise<void>;
}) {
  /** Your pick shows the moment you tap, before the server confirms it. */
  const [pending, setPending] = useState<{ turn: number; pick: Direction } | null>(null);
  const [err, setErr] = useState('');
  const friend = match.friendName ?? 'Your friend';
  const names: [string, string] = ['You', friend];
  const turn = match.turnNumber;
  const iPoint = !!look.iPoint;
  const left = (match.turnDeadlineAt ?? serverNow) - serverNow;
  const mine = look.myPick ?? (pending?.turn === turn ? pending.pick : null);
  const last = look.turns[look.turns.length - 1];

  const pick = async (choice: Direction) => {
    setErr('');
    setPending({ turn, pick: choice });
    try { await playLook(match.code, turn, choice); }
    catch (e) { setPending(null); setErr((e as Error).message); }
    await sync();
  };

  // Each turn opens with a short pause, to see how the last one went.
  const pause = left > PICK_MS && !mine;
  if (pause && !last) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center" aria-live="assertive">
        <h1 className="title">{iPoint ? 'You point first' : `${friend} points first`}</h1>
        <p className="text-xl font-bold">{iPoint ? `Point where ${friend} will look.` : `Look where ${friend} will not point.`}</p>
        <p className="text-lg">{winsRule(match.winsNeeded ?? 1)} {LOOK_RULE}</p>
      </div>
    );
  }

  const timeUp = left <= 0;
  const seconds = Math.ceil(Math.min(PICK_MS, Math.max(0, left)) / 1000);
  const status = (picked: boolean, points: boolean) => (pause ? 'Next turn soon' : picked ? 'Locked in' : points ? 'Pointing' : 'Looking');
  return (
    <>
      <Scores names={names} scores={[look.myScore, look.friendScore]} notes={[status(!!mine, iPoint), status(look.friendPicked, !iPoint)]} />
      {pause ? (
        <div className="flex flex-col gap-4" aria-live="assertive">
          <h1 className="title">{turnTitle(last, 'You', friend)}</h1>
          <LookReveal turn={last} names={names} />
          <p className="text-lg font-bold">
            {roundNews(last, 'You', friend)}{last.roundOver && ` Next, ${iPoint ? 'you point' : `${friend} points`}.`}
            {!last.mine && !last.theirs && ' If nobody picks again, the match ends and you both get your coins back.'}
          </p>
        </div>
      ) : (
        <>
          <div className="flex min-h-[56px] items-center justify-between gap-3">
            <h1 className="min-w-0 break-words text-2xl font-black" aria-live="polite">
              {mine ? `You ${iPoint ? 'point' : 'look'} ${directionName(mine)}. Waiting for ${friend}` : timeUp ? 'Time is up'
                : iPoint ? `Point where ${friend} will look` : `Look where ${friend} will not point`}
            </h1>
            <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-[28px] font-black tabular-nums ${!mine && seconds <= 3 ? 'bg-[#7A1420] text-white' : 'bg-ink text-ground'}`} aria-label={`${seconds} seconds left`}>{seconds}</span>
          </div>
          <DirectionPad key={turn} point={iPoint} picked={mine} onPick={mine || timeUp ? undefined : d => void pick(d)} />
          <ErrorNote>{err}</ErrorNote>
          {roundSoFar(last, 'You', friend) && <p className="text-lg font-bold">{roundSoFar(last, 'You', friend)}</p>}
          <p className="text-[15px] font-semibold">
            {mine ? `${friend} cannot see your pick until you have both picked.` : 'Your first tap counts. If time runs out, you lose the round.'}
          </p>
        </>
      )}
      <p className="text-[15px] font-semibold">Playing for {coins(potFor(match.stake).prize)}. {winsRule(match.winsNeeded ?? 1)}</p>
    </>
  );
}
