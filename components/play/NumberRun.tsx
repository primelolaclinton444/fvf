'use client';
import { useEffect, useRef, useState } from 'react';
import { ErrorNote } from '@/components/ui/Screen';
import { Countdown, isWanted, NumberBoard, tapsToFinish } from '@/components/play/NumberBoard';
import { finishRun, startRun } from '@/services/challenge.service';
import { potFor } from '@/lib/fees';
import { coins } from '@/lib/format';
import { gameByType } from '@/lib/games';
import type { MatchView, RunStart } from '@/types/challenge';

/** One timed run at a number game: Start, 3-2-1, then the board and the clock together. */
export function NumberRun({ match, sync }: { match: MatchView; sync: () => Promise<void> }) {
  const [counting, setCounting] = useState(false);
  const [run, setRun] = useState<RunStart | null>(null);
  const [taps, setTaps] = useState<number[]>([]);
  const [ms, setMs] = useState(0);
  const [doneMs, setDoneMs] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const startedAt = useRef(0);
  const game = gameByType(match.gameType);

  const begin = async () => {
    setErr('');
    try {
      const r = await startRun(match.code);
      startedAt.current = performance.now() - (match.myStarted ? r.elapsedMs : 0);
      setMs(performance.now() - startedAt.current);
      setRun(r);
    } catch (e) {
      setErr((e as Error).message);
      setCounting(false);
      await sync();
    }
  };

  useEffect(() => {
    if (!run || doneMs !== null) return;
    const t = setInterval(() => setMs(performance.now() - startedAt.current), 50);
    return () => clearInterval(t);
  }, [run, doneMs]);

  const send = async (all: number[], time: number) => {
    setErr(''); setSending(true);
    try { await finishRun(match.code, all, time); }
    catch (e) { setErr((e as Error).message); }
    await sync();
    setSending(false);
  };

  const tap = (n: number) => {
    if (doneMs !== null || !run || !isWanted(match.gameType, run.targets, taps, n)) return;
    const all = [...taps, n];
    setTaps(all);
    if (all.length < tapsToFinish(match.gameType)) return;
    const time = performance.now() - startedAt.current;
    setDoneMs(time);
    void send(all, time);
  };

  if (!run && !counting) {
    return (
      <>
        <h1 className="title">{match.myStarted ? 'Your run is still going' : `Ready for ${game.name}?`}</h1>
        <p className="text-[17px]">
          {match.myStarted
            ? 'Your clock kept running while you were away. Carry on to finish.'
            : `${game.how} The board and the clock appear together after a short countdown. You get one run.`}
        </p>
        <ErrorNote>{err}</ErrorNote>
        <button className="btn" onClick={() => (match.myStarted ? void begin() : setCounting(true))}>{match.myStarted ? 'Carry on' : 'Start my run'}</button>
      </>
    );
  }

  if (!run) return <Countdown onZero={() => void begin()} />;

  return (
    <>
      <NumberBoard type={match.gameType} grid={run.grid} targets={run.targets} taps={taps} ms={doneMs ?? ms} onTap={tap} />
      <ErrorNote>{err}</ErrorNote>
      {doneMs !== null && err
        ? <button className="btn" disabled={sending} onClick={() => void send(taps, doneMs)}>Send my run again</button>
        : <p className="text-[15px] font-semibold">{sending ? 'Checking your run…' : `Playing for ${coins(potFor(match.stake).prize)}.`}</p>}
    </>
  );
}
