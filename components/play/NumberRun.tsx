'use client';
import { useEffect, useRef, useState } from 'react';
import { ErrorNote } from '@/components/ui/Screen';
import { finishRun, startRun } from '@/services/challenge.service';
import { potFor } from '@/lib/fees';
import { coins } from '@/lib/format';
import { gameByType } from '@/lib/games';
import type { MatchView, RunStart } from '@/types/challenge';

/** One timed run at a number game: Start, 3-2-1, then the board and the clock together. */
export function NumberRun({ match, sync }: { match: MatchView; sync: () => Promise<void> }) {
  const [count, setCount] = useState<number | null>(null);
  const [run, setRun] = useState<RunStart | null>(null);
  const [taps, setTaps] = useState<number[]>([]);
  const [ms, setMs] = useState(0);
  const [doneMs, setDoneMs] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const startedAt = useRef(0);
  const game = gameByType(match.gameType);
  const scout = match.gameType === 'SCOUT';
  const total = scout ? 5 : 25;

  const begin = async () => {
    setErr('');
    try {
      const r = await startRun(match.code);
      startedAt.current = performance.now() - (match.myStarted ? r.elapsedMs : 0);
      setMs(performance.now() - startedAt.current);
      setRun(r);
    } catch (e) {
      setErr((e as Error).message);
      setCount(null);
      await sync();
    }
  };

  useEffect(() => {
    if (count === null) return;
    if (count === 0) { void begin(); return; }
    const t = setTimeout(() => setCount(count - 1), 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);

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

  const wanted = (n: number) => scout
    ? run!.targets!.includes(n) && !taps.includes(n)
    : n === (match.gameType === 'UP' ? taps.length + 1 : 25 - taps.length);

  const tap = (n: number) => {
    if (doneMs !== null || !wanted(n)) return;
    const all = [...taps, n];
    setTaps(all);
    if (all.length < total) return;
    const time = performance.now() - startedAt.current;
    setDoneMs(time);
    void send(all, time);
  };

  if (!run && count === null) {
    return (
      <>
        <h1 className="title">{match.myStarted ? 'Your run is still going' : `Ready for ${game.name}?`}</h1>
        <p className="text-[17px]">
          {match.myStarted
            ? 'Your clock kept running while you were away. Carry on to finish.'
            : `${game.how} The board and the clock appear together after a short countdown. You get one run.`}
        </p>
        <ErrorNote>{err}</ErrorNote>
        <button className="btn" onClick={() => (match.myStarted ? void begin() : setCount(3))}>{match.myStarted ? 'Carry on' : 'Start my run'}</button>
      </>
    );
  }

  if (!run) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center" aria-live="assertive">
        <div className="text-[180px] font-black leading-none" style={{ fontStretch: '120%' }}>{count || 'Go'}</div>
        <p className="text-xl font-bold">The board appears on zero.</p>
      </div>
    );
  }

  return (
    <>
      <div className="flex items-end justify-between">
        <div>
          <div className="text-sm font-semibold">{scout ? 'Found' : 'Tap next'}</div>
          <div className="text-[44px] font-black leading-[1.1]">
            {scout ? `${taps.length} of 5` : doneMs !== null ? 'Done' : match.gameType === 'UP' ? taps.length + 1 : 25 - taps.length}
          </div>
        </div>
        <div className="text-right">
          <div className="text-sm font-semibold">Time</div>
          <div className="text-3xl font-extrabold tabular-nums">{((doneMs ?? ms) / 1000).toFixed(1)}s</div>
        </div>
      </div>
      {scout && (
        <div className="grid grid-cols-5 gap-2">
          {run.targets!.map(n => (
            <span key={n} className={`rounded-lg py-2 text-center text-xl font-extrabold text-navy ${taps.includes(n) ? 'bg-you line-through' : 'bg-white'}`}>{n}</span>
          ))}
        </div>
      )}
      <div className="grid select-none grid-cols-5 gap-2">
        {run.grid.map(n => (
          <button key={n} onPointerDown={() => tap(n)} onClick={() => tap(n)}
            aria-label={taps.includes(n) ? `${n}, done` : String(n)}
            className={`h-16 rounded-[10px] text-2xl font-extrabold ${taps.includes(n) ? 'text-ink' : 'bg-white text-navy'}`}>
            {taps.includes(n) ? '✓' : n}
          </button>
        ))}
      </div>
      <ErrorNote>{err}</ErrorNote>
      {doneMs !== null && err
        ? <button className="btn" disabled={sending} onClick={() => void send(taps, doneMs)}>Send my run again</button>
        : <p className="text-[15px] font-semibold">{sending ? 'Checking your run…' : `Playing for ${coins(potFor(match.stake).prize)}.`}</p>}
    </>
  );
}
