import { byRound, DIRECTIONS, directionName, type LookTurn } from '@/lib/look';
import type { Direction } from '@/types/challenge';

/** The parts shared by coin matches and Practice. */
const TURN: Record<Direction, number> = { UP: 0, RIGHT: 90, DOWN: 180, LEFT: 270 };
const SHIFT: Record<Direction, [x: number, y: number]> = { UP: [0, -1], DOWN: [0, 1], LEFT: [-1, 0], RIGHT: [1, 0] };

/** A pointing hand, or a face looking the same way. */
export function LookArt({ point, way, className = '' }: { point: boolean; way: Direction; className?: string }) {
  const [x, y] = SHIFT[way];
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className} stroke="#14213D" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
      {point ? (
        <g transform={`rotate(${TURN[way]} 24 24)`}>
          <path d="M15 38H34V46H15Z" fill="#FF7A3D" />
          <path d="M16 38V31L9 25C7 22 10 19 13 21L17 24V6C17 1 24 1 24 6V19C24 16 30 16 30 20C30 17 36 18 36 22V31L33 38Z" fill="#FFFFFF" />
          <path d="M24 19V26M30 20V26" fill="none" />
        </g>
      ) : (
        <>
          <circle cx="24" cy="24" r="21" fill="#FFD34E" />
          <g transform={`translate(${x * 4} ${y * 5})`}>
            <ellipse cx="16" cy="21" rx="6" ry="7" fill="#FFFFFF" />
            <ellipse cx="32" cy="21" rx="6" ry="7" fill="#FFFFFF" />
            <circle cx={16 + x * 2.6} cy={21 + y * 3.4} r="2.6" fill="#14213D" stroke="none" />
            <circle cx={32 + x * 2.6} cy={21 + y * 3.4} r="2.6" fill="#14213D" stroke="none" />
            <path d="M20 34H28" fill="none" />
          </g>
        </>
      )}
    </svg>
  );
}

const PLACE: Record<Direction, string> = {
  UP: 'col-start-2 row-start-1', LEFT: 'col-start-1 row-start-2', RIGHT: 'col-start-3 row-start-2', DOWN: 'col-start-2 row-start-3',
};

/** The four directions, laid out the way they point. `picked` is the one that is locked in. */
export function DirectionPad({ point, picked, onPick }: { point: boolean; picked?: Direction | null; onPick?: (way: Direction) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2" role="group" aria-label={point ? 'Where to point' : 'Where to look'}>
      {DIRECTIONS.map(d => (
        <button key={d} disabled={!onPick} onClick={() => onPick?.(d)} aria-pressed={d === picked}
          className={`${PLACE[d]} flex flex-col items-center gap-1 rounded-2xl border-[3px] bg-white px-1 py-3 text-lg font-black capitalize text-navy ${d === picked ? 'border-ink' : 'border-transparent'} ${!onPick && d !== picked ? 'opacity-40' : ''}`}>
          <LookArt point={point} way={d} className="h-14 w-14" />{directionName(d)}
        </button>
      ))}
      <span aria-hidden="true" className="col-start-2 row-start-2 flex items-center justify-center text-center text-xl font-black">{point ? 'Point' : 'Look'}</span>
    </div>
  );
}

/** Both picks side by side. A catch is outlined. */
export function LookReveal({ turn, names }: { turn: LookTurn; names: [string, string] }) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {[turn.mine, turn.theirs].map((way, i) => {
        const point = turn.iPointed === (i === 0);
        return (
          <div key={i} className={`flex flex-col items-center gap-2 rounded-2xl border-[4px] bg-white p-4 text-center text-navy ${turn.caught ? 'border-ink' : 'border-transparent'}`}>
            <span className="max-w-full truncate font-bold">{names[i]}</span>
            {way ? <LookArt point={point} way={way} className="h-24 w-24" /> : <span aria-hidden="true" className="flex h-24 items-center text-5xl font-black">–</span>}
            <span className="font-black">{way ? `${point ? 'Pointed' : 'Looked'} ${directionName(way)}` : 'No pick'}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Every round of a finished match, in order. The same player points first in every round. */
export function LookRounds({ turns, names }: { turns: LookTurn[]; names: [string, string] }) {
  const first = turns[0].iPointed ? 0 : 1;
  const heading = (i: number) => `${names[i]} ${names[i] === 'You' ? 'point' : 'points'}`;
  return (
    <table className="panel block w-full">
      <tbody className="flex flex-col gap-2">
        <tr className="grid grid-cols-[20px_1fr_1fr_60px] items-end gap-1.5 text-sm">
          <th className="sr-only">Round</th>
          <th className="col-start-2 min-w-0 break-words text-left font-semibold">{heading(first)}</th>
          <th className="min-w-0 break-words text-left font-semibold">{heading(1 - first)}</th>
          <th className="text-right font-semibold">Won by</th>
        </tr>
        {byRound(turns).map((round, i) => (
          <tr key={i} className="grid grid-cols-[20px_1fr_1fr_60px] items-center gap-1.5">
            <td className="font-bold tabular-nums">{i + 1}</td>
            {[0, 1].map(j => {
              const t = round[j];
              if (!t) return <td key={j} />;
              const [pointed, looked] = t.iPointed ? [t.mine, t.theirs] : [t.theirs, t.mine];
              return (
                <td key={j}>
                  <span role="img" aria-label={`Pointed ${pointed ? directionName(pointed) : 'nowhere, out of time'}, looked ${looked ? directionName(looked) : 'nowhere, out of time'}${t.caught ? ', a catch' : ''}`}
                    className={`flex max-w-[84px] items-center justify-around rounded-lg border-[3px] bg-white py-0.5 font-bold text-navy ${t.caught ? 'border-ink' : 'border-transparent'}`}>
                    {([[pointed, true], [looked, false]] as const).map(([way, point]) => way
                      ? <LookArt key={String(point)} point={point} way={way} className="h-7 w-7" /> : <span key={String(point)} className="w-7 text-center">–</span>)}
                  </span>
                </td>
              );
            })}
            <td className="truncate text-right text-[15px] font-bold">{round[round.length - 1].won === null ? 'Nobody' : names[round[round.length - 1].won ? 0 : 1]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
