import Link from 'next/link';
import type { Mode } from '@/types/challenge';

const TAGS: Record<Mode, string> = { practice: 'PRACTICE, FREE', coins: 'COINS', live: 'LIVE, REAL MONEY' };

/** One phone-width column in the colours of the current mode. */
export function Screen({ mode, back, backLabel = 'Games', children }: {
  mode?: Mode; back?: string; backLabel?: string; children: React.ReactNode;
}) {
  return (
    <div className={`mode-${mode ?? 'none'} min-h-screen bg-ground text-ink`}>
      <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-10 pt-5">
        {(back || mode) && (
          <div className="flex min-h-[44px] items-center justify-between">
            {back ? <Link href={back} className="flex min-h-[44px] items-center pr-4 font-semibold">← {backLabel}</Link> : <span />}
            {mode && <span className="rounded-md bg-ink px-3 py-1.5 text-[13px] font-extrabold text-ground">{TAGS[mode]}</span>}
          </div>
        )}
        {children}
      </main>
    </div>
  );
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return <p role="alert" className="rounded-xl bg-[#7A1420] px-4 py-3 font-semibold text-white">{children}</p>;
}

export function Rows({ rows }: { rows: [label: string, value: string, strong?: boolean][] }) {
  return (
    <dl className="panel flex flex-col gap-2">
      {rows.map(([label, value, strong]) => (
        <div key={label} className={`flex items-baseline justify-between gap-3 ${strong ? 'text-xl font-black' : ''}`}>
          <dt>{label}</dt><dd className="text-right font-bold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
