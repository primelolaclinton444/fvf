'use client';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useWallet } from '@/contexts/WalletContext';
import { ErrorNote, Screen } from '@/components/ui/Screen';
import { Chess } from '@/components/play/Chess';
import { Connect4 } from '@/components/play/Connect4';
import { Look } from '@/components/play/Look';
import { Rps } from '@/components/play/Rps';
import { Result } from '@/components/play/Result';
import { SoloRun } from '@/components/play/SoloRun';
import { Waiting } from '@/components/play/Waiting';
import { getMatch, settleIfLate } from '@/services/challenge.service';
import { onMatchChange } from '@/lib/realtime';
import { gameByType } from '@/lib/games';
import { loginPath } from '@/lib/paths';
import type { MatchView } from '@/types/challenge';

const deadlineOf = (m: MatchView) =>
  m.settled ? null
  : m.status === 'AWAITING_OPPONENT' ? m.expiresAt
  : m.status === 'FULLY_FUNDED' ? m.readyDeadlineAt
  : m.turnDeadlineAt ?? m.matchDeadlineAt;

export default function PlayPage() {
  const code = useParams<{ code: string }>().code.toUpperCase();
  const { authed, loading } = useAuth();
  const { refresh } = useWallet();
  const router = useRouter();
  const [match, setMatch] = useState<MatchView | null | undefined>();
  const [offline, setOffline] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  /** Server clock minus this device's clock, so countdowns are right on any device. */
  const skew = useRef(0);
  const latest = useRef(0);
  const shown = useRef(0);

  const sync = useCallback(async () => {
    const id = ++latest.current;
    try {
      const m = await getMatch(code);
      if (id < shown.current) return;   // a newer answer is already on screen
      shown.current = id;
      if (m) skew.current = m.serverNow - Date.now();
      setMatch(m);
      setOffline(false);
      setNow(Date.now());
    } catch {
      if (id === latest.current) setOffline(true);
    }
  }, [code]);

  useEffect(() => {
    if (loading) return;
    if (!authed) { router.replace(loginPath(`/challenge/play/${code}`)); return; }
    void sync();
    return onMatchChange(code, () => { void sync(); });
  }, [authed, loading, code, router, sync]);

  // Live updates can drop, so check regularly too.
  // Chess, Rock Paper Scissors and Made You Look check most often, because a late update eats into a short clock.
  const pause = !match || match.settled || !gameByType(match.gameType).live ? 4000
    : (match.chess || match.rps || match.look) && match.status === 'MATCH_ACTIVE' ? 700 : 1500;
  useEffect(() => {
    if (!authed) return;
    const timer = setInterval(() => { if (!document.hidden) void sync(); }, pause);
    const onShow = () => { if (!document.hidden) void sync(); };
    document.addEventListener('visibilitychange', onShow);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onShow); };
  }, [authed, pause, sync]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  // When a deadline passes, ask for the result instead of waiting for the timer.
  const serverNow = now + skew.current;
  const deadline = match ? deadlineOf(match) : null;
  // Per-move chess clocks, Rock Paper Scissors and Made You Look allow one second for the connection, so wait for that to pass too.
  const late = deadline !== null && serverNow > deadline + (match?.moveSeconds || match?.rps || match?.look ? 2000 : 1000);
  useEffect(() => { if (late) void settleIfLate(code).then(sync).catch(() => {}); }, [late, deadline, code, sync]);

  useEffect(() => { if (match?.settled) void refresh(); }, [match?.settled, refresh]);

  const problem = offline && <ErrorNote>We lost the connection. Trying again…</ErrorNote>;

  if (!match) {
    return (
      <Screen mode="coins" back="/">
        {problem || (match === null
          ? <><h1 className="title">We could not find that match</h1><p>It may belong to a different account.</p></>
          : <p className="text-lg font-bold">Opening your match…</p>)}
      </Screen>
    );
  }

  const props = { match, serverNow, sync };
  return (
    <Screen mode="coins" back="/">
      {problem}
      {match.settled ? <Result match={match} />
        : match.chess && match.status === 'MATCH_ACTIVE' ? <Chess match={match} chess={match.chess} serverNow={serverNow} sync={sync} />
        : match.rps && match.status === 'MATCH_ACTIVE' ? <Rps match={match} rps={match.rps} serverNow={serverNow} sync={sync} />
        : match.look && match.status === 'MATCH_ACTIVE' ? <Look match={match} look={match.look} serverNow={serverNow} sync={sync} />
        : match.gameType === 'CONNECT4' && match.status === 'MATCH_ACTIVE' ? <Connect4 {...props} />
        : !gameByType(match.gameType).live && !match.myDone ? <SoloRun key={match.code} match={match} sync={sync} />
        : <Waiting {...props} />}
    </Screen>
  );
}
