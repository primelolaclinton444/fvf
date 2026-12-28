'use client';
import Link from 'next/link';
import { notFound, useParams, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useWallet } from '@/contexts/WalletContext';
import { ErrorNote, Rows, Screen } from '@/components/ui/Screen';
import { HanoiPicker, LevelPicker, SizePicker, WinsPicker } from '@/components/ui/Pickers';
import { createChallenge } from '@/services/challenge.service';
import { DEFAULT_GAME_SPEED, DEFAULT_SPEED, GAME_SPEEDS, MOVE_SPEEDS, speedFromParam, speedName, speedRule } from '@/lib/chess-speed';
import { chessDrawReturn, potFor } from '@/lib/fees';
import { coins } from '@/lib/format';
import { gameBySlug, gameByType, lengthRule } from '@/lib/games';
import { loginPath } from '@/lib/paths';
import { winsFromParam } from '@/lib/rps';
import { hasLevels, isHanoi, isMath, isSlider, levelFromParam, levelRule, sizeFromParam } from '@/lib/runs';

const AMOUNTS = [25, 50, 100, 250];

export default function CreatePage() {
  const { game: slug } = useParams<{ game: string }>();
  const params = useSearchParams();
  const { authed } = useAuth();
  const { balance, refresh } = useWallet();
  const router = useRouter();
  const rematchOf = params.get('rematch') ?? undefined;
  const [stake, setStake] = useState(() => AMOUNTS.find(a => a === Number(params.get('stake'))) ?? 50);
  const [speed, setSpeed] = useState(() => speedFromParam(params.get('speed')));
  const [size, setSize] = useState(() => sizeFromParam(params.get('size')));
  const [level, setLevel] = useState(() => levelFromParam(params.get('level')));
  const [wins, setWins] = useState(() => winsFromParam(params.get('wins')));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState(() => gameBySlug(slug)?.type);
  if (!type) notFound();
  const game = gameByType(type);

  const { fee, prize } = potFor(stake);
  const short = balance !== null && stake > balance;
  const chess = game.type === 'CHESS';
  const levels = hasLevels(game.type);
  const slider = isSlider(game.type);
  const look = game.type === 'LOOK';
  const lengths = look || game.type === 'RPS';
  const perMove = 'moveSeconds' in speed;

  const lock = async () => {
    if (!authed) { router.push(loginPath(`/challenge/create/${game.slug}`)); return; }
    setErr(''); setBusy(true);
    try {
      const code = await createChallenge(game.type, stake, rematchOf, { speed: chess ? speed : undefined, boardSize: slider ? size : undefined, level: levels ? level : undefined, wins: lengths ? wins : undefined });
      void refresh();
      router.replace(`/challenge/play/${code}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Screen mode="coins" back={rematchOf ? `/challenge/play/${rematchOf}` : `/game/${game.slug}`} backLabel="Back">
      <h1 className="title">How much is this {game.name} {rematchOf ? 'rematch' : 'match'} worth?</h1>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="Stake in coins">
        {AMOUNTS.map(a => (
          <button key={a} onClick={() => setStake(a)} aria-pressed={a === stake}
            className={`min-h-[60px] rounded-xl border-2 border-ink text-xl font-black ${a === stake ? 'bg-ink text-ground' : ''}`}>{a}</button>
        ))}
      </div>
      {isHanoi(game.type) && (
        <>
          <h2 className="text-lg font-extrabold">Starting discs</h2>
          <HanoiPicker type={game.type} onPick={setType} />
        </>
      )}
      {levels && (
        <>
          <h2 className="text-lg font-extrabold">Level</h2>
          <LevelPicker level={level} onPick={setLevel} />
          <p className="text-[15px]">{levelRule(game.type, level)} You both get exactly the same puzzle.</p>
        </>
      )}
      {isMath(game.type) && <p className="text-[15px]">You both get the same 20 questions, in the same order.</p>}
      {slider && (
        <>
          <h2 className="text-lg font-extrabold">Board size</h2>
          <SizePicker size={size} onPick={setSize} />
          <p className="text-[15px]">{game.type === 'SLIDER_SHUFFLE' ? 'You both get the same shuffled target and the same starting board.' : 'You both get the same starting board.'}</p>
        </>
      )}
      {lengths && (
        <>
          <h2 className="text-lg font-extrabold">Match length</h2>
          <WinsPicker wins={wins} onPick={setWins} />
          <p className="text-[15px]">{lengthRule(game.type, wins)}</p>
        </>
      )}
      {chess && (
        <>
          <h2 className="text-lg font-extrabold">Clock</h2>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Kind of clock">
            {[true, false].map(each => (
              <button key={String(each)} onClick={() => { if (each !== perMove) setSpeed(each ? DEFAULT_SPEED : DEFAULT_GAME_SPEED); }} aria-pressed={each === perMove}
                className={`min-h-[48px] rounded-xl border-2 border-ink font-extrabold ${each === perMove ? 'bg-ink text-ground' : ''}`}>{each ? 'Per move' : 'Whole game'}</button>
            ))}
          </div>
          <div className={`grid gap-2 ${perMove ? 'grid-cols-3' : 'grid-cols-2'}`} role="group" aria-label="Speed">
            {(perMove ? MOVE_SPEEDS : GAME_SPEEDS).map(s => (
              <button key={speedName(s)} onClick={() => setSpeed(s)} aria-pressed={s === speed}
                className={`min-h-[52px] rounded-xl border-2 border-ink text-lg font-black ${s === speed ? 'bg-ink text-ground' : ''}`}>{speedName(s)}</button>
            ))}
          </div>
          <p className="text-[15px]">{speedRule(speed)} If your clock runs out, you lose.</p>
        </>
      )}
      <Rows rows={[
        ['You put in', coins(stake)],
        ['Your friend puts in', coins(stake)],
        ['Fee, 10% of the pot', coins(fee)],
        ['Winner gets', coins(prize), true],
      ]} />
      <p className="text-[15px]">
        {chess ? `If nobody accepts, you get your full stake back. If it is a draw, you each get ${coins(chessDrawReturn(stake))} back, after the 10% fee.`
          : lengths ? `If nobody accepts, or neither of you picks for two ${look ? 'turns' : 'rounds'} in a row, you get your full stake back.`
          : 'If nobody accepts, or it is a draw, you get your full stake back.'}
      </p>
      <ErrorNote>{err}</ErrorNote>
      {short ? (
        <>
          <p className="font-bold">You have {coins(balance)}, which is not enough for this stake.</p>
          <Link href="/balances" className="btn">Add free coins</Link>
        </>
      ) : (
        <button className="btn" onClick={lock} disabled={busy}>{busy ? 'Locking…' : authed ? `Lock ${coins(stake)}` : 'Log in to play'}</button>
      )}
      <p className="text-center text-[15px]">{game.live ? 'Next, you invite your friend.' : 'Next, you play your run, then invite your friend.'}</p>
    </Screen>
  );
}
