'use client';
import { useEffect, useRef, useState } from 'react';
import { press, type BoardProps } from '@/components/play/board';
import { SUMS, sumAt } from '@/lib/runs';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Delete', '0', 'OK'];

/** One sum at a time with a number pad. Each sum gets one try. */
export function MathBoard({ grid, progress: answers, done, onProgress, clock }: BoardProps) {
  const [typed, setTyped] = useState('');
  const i = answers.length;
  const last = i > 0 ? sumAt(grid, i - 1) : null;
  const wrong = last && answers[i - 1] !== last.answer;

  const hit = (key: string) => {
    if (done) return;
    if (key === 'Delete') setTyped(typed.slice(0, -1));
    else if (key !== 'OK') setTyped(typed.length < 4 ? typed + key : typed);
    else if (typed) { setTyped(''); onProgress([...answers, Number(typed)]); }
  };

  const latest = useRef(hit);
  latest.current = hit;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key === 'Enter' ? 'OK' : e.key === 'Backspace' ? 'Delete' : e.key;
      if (KEYS.includes(key)) { e.preventDefault(); latest.current(key); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <div className="flex items-end justify-between">
        <div>
          <div className="text-sm font-semibold">Question</div>
          <div className="text-[44px] font-black leading-[1.1]">{done ? 'Done' : `${i + 1} of ${SUMS}`}</div>
        </div>
        {clock}
      </div>
      <div className="panel flex flex-col items-center gap-2 py-5">
        <div className="text-[44px] font-black leading-none tabular-nums" aria-live="polite">{sumAt(grid, Math.min(i, SUMS - 1)).text}</div>
        <div className="flex h-14 w-36 items-center justify-center rounded-xl bg-white text-4xl font-black tabular-nums text-navy" aria-label="Your answer">{typed}</div>
      </div>
      <p role="status" className={`flex min-h-[44px] items-center justify-center rounded-xl px-3 text-center font-bold ${wrong ? 'bg-[#7A1420] text-white' : ''}`}>
        {!last ? 'Type the answer, then press OK.' : wrong ? `${last.text} is ${last.answer}. 5 seconds added.` : 'Right!'}
      </p>
      <div className="grid select-none grid-cols-3 gap-2">
        {KEYS.map(key => (
          <button key={key} {...press(() => hit(key))} disabled={done}
            className={`h-14 rounded-xl font-extrabold ${key === 'OK' ? 'bg-action text-xl text-action-ink' : key === 'Delete' ? 'bg-card text-base text-ink' : 'bg-white text-2xl text-navy'}`}>{key}</button>
        ))}
      </div>
    </>
  );
}
