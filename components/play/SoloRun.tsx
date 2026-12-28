'use client';
import { useState } from 'react';
import { ErrorNote } from '@/components/ui/Screen';
import { Countdown, RunBoard } from '@/components/play/RunBoard';
import { TargetPattern } from '@/components/play/SliderBoard';
import { useRun } from '@/components/play/useRun';
import { cancelChallenge, finishRun, startRun } from '@/services/challenge.service';
import { potFor } from '@/lib/fees';
import { coins } from '@/lib/format';
import { gameByType, matchName } from '@/lib/games';
import { clearProgress, readProgress, saveProgress } from '@/lib/run-progress';
import { isFinished, movesToSend } from '@/lib/runs';
import type { MatchView } from '@/types/challenge';

/** One timed run for coins: Start, 3-2-1, then the board and the clock together. */
export function SoloRun({ match, sync }: { match: MatchView; sync: () => Promise<void> }) {
  const [counting, setCounting] = useState(false);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const type = match.gameType;
  const run = useRun(type);
  const game = gameByType(type);

  const send = async (progress: number[], ms: number) => {
    setErr(''); setSending(true);
    try { await finishRun(match.code, movesToSend(type, progress), ms); clearProgress(match.code); }
    catch (e) { setErr((e as Error).message); }
    await sync();
    setSending(false);
  };

  const begin = async () => {
    setErr('');
    try {
      const r = await startRun(match.code);
      const from = run.open(r, match.myStarted ? r.elapsedMs : 0, match.myStarted ? readProgress(match.code) : null);
      // Finished before a reload, but never sent.
      if (isFinished(type, r, from)) void send(from, run.advance(r, from)!);
    } catch (e) {
      setErr((e as Error).message);
      setCounting(false);
      await sync();
    }
  };

  const onProgress = (next: number[]) => {
    saveProgress(match.code, next);
    const ms = run.advance(run.puzzle!, next);
    if (ms !== null) void send(next, ms);
  };

  const cancel = async () => {
    setErr(''); setSending(true);
    try { await cancelChallenge(match.code); clearProgress(match.code); }
    catch (e) { setErr((e as Error).message); }
    await sync();
    setSending(false);
  };

  if (!run.puzzle && !counting) {
    return (
      <>
        <h1 className="title">{match.myStarted ? 'Your run is still going' : `Ready for ${matchName(match)}?`}</h1>
        <p className="text-[17px]">
          {match.myStarted
            ? 'Your clock kept running while you were away. Carry on to finish.'
            : `${game.how} The board and the clock appear together after a short countdown. You get one run.`}
        </p>
        {game.rule && !match.myStarted && <p className="font-bold">{game.rule}</p>}
        {match.target && !match.myStarted && <TargetPattern tiles={match.target} />}
        <ErrorNote>{err}</ErrorNote>
        <button className="btn" onClick={() => (match.myStarted ? void begin() : setCounting(true))}>{match.myStarted ? 'Carry on' : 'Start my run'}</button>
        {match.status === 'AWAITING_OPPONENT' && <button className="btn-plain" disabled={sending} onClick={cancel}>Cancel and get my coins back</button>}
      </>
    );
  }

  if (!run.puzzle) return <Countdown onZero={() => void begin()} />;

  return (
    <>
      <RunBoard type={type} run={run} onProgress={onProgress} />
      <ErrorNote>{err}</ErrorNote>
      {run.doneMs !== null && err
        ? <button className="btn" disabled={sending} onClick={() => void send(run.progress, run.doneMs!)}>Send my run again</button>
        : <p className="text-[15px] font-semibold">{sending ? 'Checking your run…' : `Playing for ${coins(potFor(match.stake).prize)}.`}</p>}
    </>
  );
}
