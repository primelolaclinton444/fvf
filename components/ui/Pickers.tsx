import { LEVELS, levelName, SIZES, sizeName } from '@/lib/runs';
import { WINS, winsName } from '@/lib/rps';
import type { GameType, Level } from '@/types/challenge';

function Picker<T extends string | number>({ label, options, name, picked, onPick }: {
  label: string; options: T[]; name: (option: T) => string; picked: T; onPick: (option: T) => void;
}) {
  return (
    <div className={`grid gap-2 ${options.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`} role="group" aria-label={label}>
      {options.map(o => (
        <button key={o} onClick={() => onPick(o)} aria-pressed={o === picked}
          className={`min-h-[52px] rounded-xl border-2 border-ink text-lg font-black ${o === picked ? 'bg-ink text-ground' : ''}`}>{name(o)}</button>
      ))}
    </div>
  );
}

export const SizePicker = ({ size, onPick }: { size: number; onPick: (size: number) => void }) =>
  <Picker label="Board size" options={SIZES} name={sizeName} picked={size} onPick={onPick} />;

export const LevelPicker = ({ level, onPick }: { level: Level; onPick: (level: Level) => void }) =>
  <Picker label="Level" options={LEVELS} name={levelName} picked={level} onPick={onPick} />;

/** Tower of Hanoi comes in two versions, each a game type of its own. */
export const HanoiPicker = ({ type, onPick }: { type: GameType; onPick: (type: GameType) => void }) =>
  <Picker label="Starting discs" options={['HANOI', 'HANOI_SHUFFLE']} name={o => (o === 'HANOI' ? 'Classic' : 'Shuffle')} picked={type} onPick={onPick} />;

export const WinsPicker = ({ wins, onPick }: { wins: number; onPick: (wins: number) => void }) =>
  <Picker label="Match length" options={WINS} name={winsName} picked={wins} onPick={onPick} />;
