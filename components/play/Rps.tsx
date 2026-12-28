'use client';
import { useState } from 'react';
import { PickButtons, Reveal, Scores } from '@/components/play/RpsTable';
import { ErrorNote } from '@/components/ui/Screen';
import { playRps } from '@/services/challenge.service';
import { potFor } from '@/lib/fees';
import { coins } from '@/lib/format';
import { PICK_MS, PICK_RULE, pickName, reason, winsRule } from '@/lib/rps';
import type { MatchView, RpsPick, RpsView } from '@/types/challenge';

export function Rps({ match, rps, serverNow, sync }: {
  match: MatchView; rps: RpsView; serverNow: number; sync: () => Promise<void>;
}) {
  /** Your pick shows the moment you tap, before the server confirms it. */
  const [pending, setPending] = useState<{ round: number; pick: RpsPick } | null>(null);
  const [err, setErr] = useState('');
  const friend = match.friendName ?? 'Your friend';
  const names: [string, string] = ['You', friend];
  const round = match.turnNumber;
  const left = (match.turnDeadlineAt ?? serverNow) - serverNow;
  const mine = rps.myPick ?? (pending?.round === round ? pending.pick : null);
  const last = rps.rounds[rps.rounds.length - 1];

  const pick = async (choice: RpsPick) => {
    setErr('');
    setPending({ round, pick: choice });
    try { await playRps(match.code, round, choice); }
    catch (e) { setPending(null); setErr((e as Error).message); }
    await sync();
  };

  // Each round opens with a short pause, to see how the last one went.
  const pause = left > PICK_MS && !mine;
  if (pause && !last) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center" aria-live="assertive">
        <h1 className="title">Get ready</h1>
        <p className="text-xl font-bold">{winsRule(match.winsNeeded ?? 1)}</p>
        <p className="text-lg">{PICK_RULE}</p>
      </div>
    );
  }

  const timeUp = left <= 0;
  const seconds = Math.ceil(Math.min(PICK_MS, Math.max(0, left)) / 1000);
  const status = (picked: boolean) => (pause ? 'Next round soon' : picked ? 'Locked in' : 'Picking');
  return (
    <>
      <Scores names={names} scores={[rps.myScore, rps.friendScore]} notes={[status(!!mine), status(rps.friendPicked)]} />
      {pause ? (
        <div className="flex flex-col gap-4" aria-live="assertive">
          <h1 className="title">{last.won === null ? 'No winner, play again' : last.won ? 'You won the round' : `${friend} won the round`}</h1>
          <Reveal round={last} names={names} />
          <p className="text-lg font-bold">
            {reason(last, friend)}{!last.mine && !last.theirs && ' If that happens again, the match ends and you both get your coins back.'}
          </p>
        </div>
      ) : (
        <>
          <div className="flex min-h-[56px] items-center justify-between gap-3">
            <h1 className="text-2xl font-black" aria-live="polite">
              {mine ? `${pickName(mine)} locked in. Waiting for ${friend}` : timeUp ? 'Time is up' : 'Make your pick'}
            </h1>
            <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-[28px] font-black tabular-nums ${!mine && seconds <= 3 ? 'bg-[#7A1420] text-white' : 'bg-ink text-ground'}`} aria-label={`${seconds} seconds left`}>{seconds}</span>
          </div>
          <PickButtons picked={mine} onPick={mine || timeUp ? undefined : p => void pick(p)} />
          <ErrorNote>{err}</ErrorNote>
          <p className="text-[15px] font-semibold">
            {mine ? `${friend} cannot see your pick until you have both picked.` : 'Your first tap counts. If time runs out, you lose the round.'}
          </p>
        </>
      )}
      <p className="text-[15px] font-semibold">Playing for {coins(potFor(match.stake).prize)}. {winsRule(match.winsNeeded ?? 1)}</p>
    </>
  );
}
