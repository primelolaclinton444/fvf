import { SIZES, sizeName } from '@/lib/runs';

export function SizePicker({ size, onPick }: { size: number; onPick: (size: number) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2" role="group" aria-label="Board size">
      {SIZES.map(s => (
        <button key={s} onClick={() => onPick(s)} aria-pressed={s === size}
          className={`min-h-[52px] rounded-xl border-2 border-ink text-lg font-black ${s === size ? 'bg-ink text-ground' : ''}`}>{sizeName(s)}</button>
      ))}
    </div>
  );
}
