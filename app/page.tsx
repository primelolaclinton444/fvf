'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useWallet } from '@/contexts/WalletContext';
import { ErrorNote, Screen } from '@/components/ui/Screen';
import { listMyMatches, settleIfLate } from '@/services/challenge.service';
import { onMyMatchesChange } from '@/lib/realtime';
import { coins } from '@/lib/format';
import { Piece } from '@/components/play/ChessBoard';
import { HanoiArt } from '@/components/play/HanoiBoard';
import { LinkArt } from '@/components/play/LinkBoard';
import { LookArt } from '@/components/play/LookTable';
import { PickArt } from '@/components/play/RpsTable';
import { GAMES, gameByType, matchName } from '@/lib/games';
import { inviteCode } from '@/lib/paths';
import { PICKS } from '@/lib/rps';
import type { GameType, MatchSummary } from '@/types/challenge';

/** What a match needs next, in plain words, and whether it is waiting on you. */
function nextStep(m: MatchSummary): { text: string; yours: boolean } {
  const friend = m.friendName ?? 'your friend';
  const Friend = m.friendName ?? 'Your friend';
  if (m.invited) return { text: `${Friend} wants a rematch`, yours: true };
  if (gameByType(m.gameType).live) {
    if (m.status === 'AWAITING_OPPONENT') return { text: 'Waiting for a friend to join', yours: false };
    if (m.status === 'FULLY_FUNDED') return m.myReady ? { text: `Waiting for ${friend}`, yours: false } : { text: `${Friend} joined. Tap Ready`, yours: true };
    if (m.gameType === 'RPS' || m.gameType === 'LOOK') return m.myTurn ? { text: 'Make your pick', yours: true } : { text: `Waiting for ${friend} to pick`, yours: false };
    return m.myTurn ? { text: 'Your turn', yours: true } : { text: `Waiting for ${friend}'s move`, yours: false };
  }
  if (!m.myDone) return { text: 'Play your run', yours: true };
  return { text: m.status === 'AWAITING_OPPONENT' ? 'Waiting for a friend to accept' : `Waiting for ${friend}'s run`, yours: false };
}

export default function HomePage() {
  const { authed, uid, loading } = useAuth();
  const { balance, refresh } = useWallet();
  const router = useRouter();
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const id = ++latest.current;
    if (!uid) { setMatches([]); return; }
    try {
      let list = await listMyMatches();
      const late = list.filter(m => m.lapsed);
      if (late.length) {
        await Promise.all(late.map(m => settleIfLate(m.code)));
        list = await listMyMatches();
        void refresh();
      }
      if (id === latest.current) setMatches(list);
    } catch { /* the next refresh tries again */ }
  }, [uid, refresh]);

  useEffect(() => {
    void reload();
    if (!uid) return;
    const stop = onMyMatchesChange(() => { void reload(); });
    const timer = setInterval(() => { if (!document.hidden) void reload(); }, 8000);
    return () => { stop(); clearInterval(timer); };
  }, [reload, uid]);

  const openInvite = (e: React.FormEvent) => {
    e.preventDefault();
    const c = inviteCode(code);
    if (!c) { setErr('That does not look like an invite link or code.'); return; }
    router.push(`/challenge/join/${c}`);
  };

  const sorted = matches.map(m => ({ m, step: nextStep(m) })).sort((a, b) => Number(b.step.yours) - Number(a.step.yours));

  return (
    <Screen>
      <header className="flex min-h-[44px] items-center justify-between">
        <div className="text-[23px] font-black" style={{ fontStretch: '118%' }}>Play4Stakes</div>
        {authed ? (
          <Link href="/balances" className="flex min-h-[44px] items-center rounded-xl bg-[#FFD34E] px-4 font-extrabold text-[#2B2000]">
            {balance === null ? 'Coins' : coins(balance)}
          </Link>
        ) : !loading && <Link href="/auth" className="flex min-h-[44px] items-center rounded-xl bg-navy px-4 font-extrabold text-white">Log in</Link>}
      </header>

      {!authed && !loading && <p className="text-lg text-quiet">Challenge a friend. Lock your stakes. The winner takes the pot.</p>}

      {sorted.map(({ m, step }) => (
        <Link key={m.code} href={m.invited ? `/challenge/join/${m.code}` : `/challenge/play/${m.code}`}
          className={`flex items-center justify-between gap-3 rounded-2xl p-4 ${step.yours ? 'bg-navy text-white' : 'bg-white text-navy'}`}>
          <span>
            <span className="block text-lg font-extrabold">{step.text}</span>
            <span className={step.yours ? 'text-[#C9D3E8]' : 'text-quiet'}>{matchName(m)}, {coins(m.stake)}</span>
          </span>
          <span className={`rounded-lg px-4 py-2.5 font-extrabold ${step.yours ? 'bg-white text-navy' : 'bg-[#E9EEF5]'}`}>Open</span>
        </Link>
      ))}

      <h1 className="title mt-1">Pick a game</h1>
      {[false, true].map(live => (
        <section key={String(live)} className="flex flex-col gap-2.5">
          <h2 className="text-lg font-extrabold">{live ? 'Live, both there at once' : 'Play any time, best result wins'}</h2>
          <div className="grid grid-cols-2 gap-3">
            {GAMES.filter(g => g.live === live && !g.variantOf).map(g => (
              <Link key={g.slug} href={`/game/${g.slug}`} className="flex flex-col gap-2.5 rounded-2xl bg-white p-3.5">
                <GameArt type={g.type} />
                <span>
                  <span className="block text-[17px] font-extrabold">{g.name}</span>
                  <span className="block text-sm leading-tight text-quiet">{g.short}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      ))}

      <form onSubmit={openInvite} className="flex flex-col gap-2">
        <label htmlFor="code" className="font-bold">Have an invite?</label>
        <div className="flex gap-2">
          <input id="code" value={code} onChange={e => { setCode(e.target.value); setErr(''); }} placeholder="Paste the link or code" autoComplete="off" className="field" />
          <button className="min-h-[48px] rounded-xl bg-navy px-5 font-extrabold text-white">Open</button>
        </div>
      </form>
      <ErrorNote>{err}</ErrorNote>
    </Screen>
  );
}

const ART: Record<Exclude<GameType, 'CONNECT4' | 'CHESS' | 'RPS' | 'LOOK' | 'HANOI' | 'HANOI_SHUFFLE' | 'LINK'>, [cells: (number | string)[], lit: (number | string)[]]> = {
  SCOUT: [[7, 18, 3, 22, 11, 5, 14, 9, 20], [18, 5, 20]],
  DOWN: [[24, 6, 25, 13, 23, 2, 17, 8, 22], [25, 24, 23]],
  UP: [[3, 19, 1, 12, 2, 8, 16, 21, 4], [1, 2, 3]],
  DOWN50: [[31, 50, 7, 49, 22, 12, 38, 48, 5], [50, 49, 48]],
  UP50: [[1, 27, 44, 36, 2, 15, 50, 9, 3], [1, 2, 3]],
  MATH: [[7, '×', 8, 63, '÷', 9, 24, '+', 18], ['×', '÷', '+']],
  SUMMER_TIME: [[38, '+', 27, 14, '+', 59, 62, '+', 21], ['+']],
  MINUS_MADNESS: [[84, '−', 37, 95, '−', 48, 60, '−', 13], ['−']],
  SUDOKU: [['', 5, '', 9, '', 1, '', 7, 3], [5, 7]],
  SLIDER: [[1, 2, 3, 4, 5, 6, 7, 8, ''], [1, 2, 3, 4, 5, 6, 7, 8]],
  SLIDER_SHUFFLE: [[6, 2, 8, 1, 7, 3, 5, 4, ''], [6, 2, 8]],
};

function GameArt({ type }: { type: GameType }) {
  if (type === 'HANOI' || type === 'HANOI_SHUFFLE') return <HanoiArt />;
  if (type === 'LINK') return <LinkArt />;
  if (type === 'RPS') {
    return (
      <span aria-hidden="true" className="grid h-[102px] grid-cols-2 place-items-center">
        {PICKS.map((p, i) => <PickArt key={p} pick={p} className={`h-12 w-12 ${i === 0 ? 'col-span-2' : ''}`} />)}
      </span>
    );
  }
  if (type === 'LOOK') {
    return (
      <span aria-hidden="true" className="flex h-[102px] items-center justify-center gap-2">
        <LookArt point way="RIGHT" className="h-14 w-14" /><LookArt point={false} way="RIGHT" className="h-14 w-14" />
      </span>
    );
  }
  return (
    <span aria-hidden="true" className="grid grid-cols-3 gap-1.5">
      {type === 'CONNECT4'
        ? ['#E3EAF4', '#E3EAF4', '#FF7A3D', '#2B4C9B', '#FF7A3D', '#2B4C9B', '#FF7A3D', '#2B4C9B', '#2B4C9B'].map((bg, i) =>
            <span key={i} className="h-[30px] w-[30px] justify-self-center rounded-full" style={{ background: bg }} />)
        : type === 'CHESS'
        ? ['', 'k', '', 'N', '', 'q', '', 'P', ''].map((piece, i) =>
            <span key={i} className={`flex h-[30px] items-center justify-center ${i % 2 ? 'bg-[#8FA9CC]' : 'bg-[#E3EAF4]'}`}>{piece && <Piece piece={piece} className="h-7 w-7" />}</span>)
        : ART[type][0].map((n, i) =>
            <span key={i} className={`flex h-[30px] items-center justify-center rounded-md text-sm font-extrabold ${ART[type][1].includes(n) ? 'bg-[#FFD34E]' : 'bg-[#E3EAF4]'}`}>{n}</span>)}
    </span>
  );
}
