import { PICKS, pickName, type Round } from '@/lib/rps';
import type { RpsPick } from '@/types/challenge';

/** The parts shared by coin matches and Practice. */
export function PickArt({ pick, className = '' }: { pick: RpsPick; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className} stroke="#14213D" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
      {pick === 'ROCK' && <>
        <path d="M6 33 11 17 23 8 36 12 43 26 38 39 15 41Z" fill="#9AA7BA" />
        <path d="M11 17 22 21 36 12M22 21 19 41" fill="none" />
      </>}
      {pick === 'PAPER' && <>
        <path d="M10 5H29L38 14V43H10Z" fill="#FFFFFF" />
        <path d="M29 5V14H38M16 22H32M16 29H32M16 36H26" fill="none" />
      </>}
      {pick === 'SCISSORS' && <>
        <path d="M14 5 28 33 24 35Z" fill="#DCE4EF" />
        <path d="M34 5 20 33 24 35Z" fill="#DCE4EF" />
        <circle cx="15" cy="37" r="6" fill="none" stroke="#14213D" strokeWidth="6.5" /><circle cx="15" cy="37" r="6" fill="none" stroke="#FF7A3D" strokeWidth="3" />
        <circle cx="33" cy="37" r="6" fill="none" stroke="#14213D" strokeWidth="6.5" /><circle cx="33" cy="37" r="6" fill="none" stroke="#FF7A3D" strokeWidth="3" />
      </>}
    </svg>
  );
}

/** The three choices. `picked` is the one that is locked in. */
export function PickButtons({ picked, onPick }: { picked?: RpsPick | null; onPick?: (pick: RpsPick) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2.5" role="group" aria-label="Your pick">
      {PICKS.map(p => (
        <button key={p} disabled={!onPick} onClick={() => onPick?.(p)} aria-pressed={p === picked}
          className={`flex flex-col items-center gap-2 rounded-2xl border-[3px] bg-white px-1 py-5 text-lg font-black text-navy ${p === picked ? 'border-ink' : 'border-transparent'} ${!onPick && p !== picked ? 'opacity-40' : ''}`}>
          <PickArt pick={p} className="h-[72px] w-[72px]" />{pickName(p)}
        </button>
      ))}
    </div>
  );
}

export function Scores({ names, scores, notes }: { names: [string, string]; scores: [number, number]; notes: [string, string] }) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {[0, 1].map(i => (
        <div key={i} className="flex items-center justify-between gap-2 rounded-xl bg-card p-3">
          <span className="min-w-0"><span className="block truncate font-extrabold">{names[i]}</span><span className="block text-sm">{notes[i]}</span></span>
          <span className="text-[32px] font-black leading-none tabular-nums" aria-label={`${scores[i]} won`}>{scores[i]}</span>
        </div>
      ))}
    </div>
  );
}

/** Both picks side by side, with the winner outlined. */
export function Reveal({ round, names }: { round: Round; names: [string, string] }) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {[round.mine, round.theirs].map((pick, i) => (
        <div key={i} className={`flex flex-col items-center gap-2 rounded-2xl border-[4px] bg-white p-4 text-center text-navy ${round.won === (i === 0) ? 'border-ink' : 'border-transparent'}`}>
          <span className="max-w-full truncate font-bold">{names[i]}</span>
          {pick ? <PickArt pick={pick} className="h-24 w-24" /> : <span aria-hidden="true" className="flex h-24 items-center text-5xl font-black">–</span>}
          <span className="text-lg font-black">{pick ? pickName(pick) : 'No pick'}</span>
        </div>
      ))}
    </div>
  );
}

/** Every round of a finished match, in order. */
export function RoundList({ rounds, names }: { rounds: Round[]; names: [string, string] }) {
  return (
    <ol className="panel flex flex-col gap-2">
      {rounds.map(({ mine, theirs, won }, i) => (
        <li key={i} className="flex items-center justify-between gap-3">
          <span className="shrink-0">Round {i + 1}</span>
          <span className="flex min-w-0 items-center gap-2 font-bold">
            {[mine, theirs].map((pick, j) => (
              <span key={j} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-navy" role="img" aria-label={`${names[j]}: ${pick ? pickName(pick) : 'no pick'}`}>
                {pick ? <PickArt pick={pick} className="h-7 w-7" /> : '–'}
              </span>
            ))}
            <span className="w-24 truncate text-right">{won === null ? 'Tie' : names[won ? 0 : 1]}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
