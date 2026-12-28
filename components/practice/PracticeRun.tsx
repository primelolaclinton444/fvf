'use client';
import { useEffect, useState } from 'react';
import { AfterPractice } from '@/components/practice/AfterPractice';
import { Countdown, RunBoard } from '@/components/play/RunBoard';
import { TargetPattern } from '@/components/play/SliderBoard';
import { useRun } from '@/components/play/useRun';
import { HanoiPicker, LevelPicker, SizePicker } from '@/components/ui/Pickers';
import { runTime } from '@/lib/format';
import { gameByType, matchName } from '@/lib/games';
import { readBest, saveBest } from '@/lib/practice';
import { hasLevels, isHanoi, isSlider, levelRule, newPuzzle, sliderTarget } from '@/lib/runs';
import type { GameType, Level } from '@/types/challenge';

export function PracticeRun({ type: startType, invite, startSize, startLevel }: {
  type: GameType; invite: string | null; startSize: number; startLevel: Level;
}) {
  const [type, setType] = useState(startType);
  const slider = isSlider(type);
  const levels = hasLevels(type);
  const run = useRun(type);
  const [size, setSize] = useState(startSize);
  const [level, setLevel] = useState(startLevel);
  const boardSize = slider ? size : null;
  const variant = slider ? size : levels ? level : null;
  /** Sliders and games with levels have a choice to make first, so they wait for Start. Other games count down straight away. */
  const [target, setTarget] = useState<number[] | null>(null);
  const [counting, setCounting] = useState(!slider && !levels);
  /** The best time before this run. */
  const [best, setBest] = useState<number | null>(null);

  useEffect(() => { setBest(readBest(type, variant)); }, [type, variant]);
  useEffect(() => { if (slider) setTarget(sliderTarget(type, size)); }, [slider, type, size]);

  const onProgress = (next: number[]) => {
    const ms = run.advance(run.puzzle!, next);
    if (ms === null) return;
    const total = Math.round(ms + run.penaltyFor(next));
    if (best === null || total < best) saveBest(type, variant, total);
  };

  const again = () => {
    setBest(readBest(type, variant) ?? best);
    if (slider) setTarget(sliderTarget(type, size));
    if (variant) setCounting(false);
    run.reset();
  };

  if (!run.puzzle && counting) return <Countdown onZero={() => run.open(newPuzzle(type, size, level, target))} />;

  if (!run.puzzle) {
    return (
      <>
        <h1 className="title">{gameByType(type).name}</h1>
        {isHanoi(type) && <HanoiPicker type={type} onPick={setType} />}
        {slider ? <SizePicker size={size} onPick={setSize} /> : <LevelPicker level={level} onPick={setLevel} />}
        {levels && levelRule(type, level) && <p className="text-[15px]">{levelRule(type, level)}</p>}
        {target && <TargetPattern tiles={target} />}
        <button className="btn" onClick={() => setCounting(true)}>Start</button>
      </>
    );
  }

  if (run.doneMs !== null) {
    const total = Math.round(run.doneMs + run.penaltyMs);
    return (
      <>
        <p className="text-lg font-bold">{matchName({ gameType: type, boardSize, level: levels ? level : null })}</p>
        <h1 className="title text-[56px] tabular-nums">{runTime(total)}</h1>
        {run.penaltyMs > 0 && <p className="text-lg">That includes {run.penaltyMs / 1000} seconds for wrong answers.</p>}
        <p className="text-lg">
          {best === null ? 'That is your first time to beat.'
            : total < best ? `New best! You beat your old time of ${runTime(best)}.`
            : `Your best is still ${runTime(best)}.`}
        </p>
        <AfterPractice type={type} options={slider ? `?size=${size}` : levels ? `?level=${level}` : ''} invite={invite} onAgain={again} />
      </>
    );
  }

  return (
    <>
      <RunBoard type={type} run={run} onProgress={onProgress} />
      <p className="text-[15px] font-semibold">{best === null ? 'Your first run sets your best time.' : `Your best: ${runTime(best)}`}</p>
    </>
  );
}
