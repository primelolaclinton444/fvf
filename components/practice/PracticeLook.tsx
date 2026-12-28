'use client';
import { useState } from 'react';
import { AfterPractice } from '@/components/practice/AfterPractice';
import { DirectionPad, LookReveal, LookRounds } from '@/components/play/LookTable';
import { Scores } from '@/components/play/RpsTable';
import { WinsPicker } from '@/components/ui/Pickers';
import { DIRECTIONS, playTurn, roundNews, roundSoFar, turnTitle, type LookTurn } from '@/lib/look';
import { winsRule } from '@/lib/rps';
import type { Direction } from '@/types/challenge';

export function PracticeLook({ invite, startWins }: { invite: string | null; startWins: number }) {
  const [wins, setWins] = useState(startWins);
  const [rival, setRival] = useState<'computer' | 'friend' | null>(null);
  const [turns, setTurns] = useState<LookTurn[]>([]);
  /** Player 1's hidden pick, while the phone goes to player 2. */
  const [held, setHeld] = useState<Direction | null>(null);
  const [passed, setPassed] = useState(false);
  const [showing, setShowing] = useState(false);

  const newGame = () => { setTurns([]); setHeld(null); setPassed(false); setShowing(false); };

  if (!rival) {
    return (
      <>
        <h1 className="title">Who do you want to play?</h1>
        <WinsPicker wins={wins} onPick={setWins} />
        <p className="text-[15px]">{winsRule(wins)}</p>
        {([['computer', 'The computer', 'It picks at random, so there is no trick to it.'],
          ['friend', 'A friend, on this phone', 'Pick in secret, then pass the phone.']] as const).map(([id, name, desc]) => (
          <button key={id} onClick={() => { newGame(); setRival(id); }} className="panel p-[18px] text-left">
            <span className="block text-[19px] font-extrabold">{name}</span>
            <span className="block text-quiet">{desc}</span>
          </button>
        ))}
      </>
    );
  }

  const friend = rival === 'friend';
  const names: [string, string] = friend ? ['Player 1', 'Player 2'] : ['You', 'Computer'];
  const [me, them] = names;
  const scores: [number, number] = [turns.filter(t => t.won === true).length, turns.filter(t => t.won === false).length];
  const over = Math.max(...scores) >= wins;
  const last = turns[turns.length - 1];
  // Pointing swaps every turn, and player 1 starts.
  const iPoint = turns.length % 2 === 0;

  const finish = (mine: Direction, theirs: Direction) => {
    setTurns([...turns, playTurn(turns, iPoint, mine, theirs)]);
    setHeld(null); setPassed(false); setShowing(true);
  };
  const pick = (choice: Direction) => {
    if (!friend) finish(choice, DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)]);
    else if (held) finish(held, choice);
    else setHeld(choice);
  };

  if (showing) {
    return (
      <>
        <Scores names={names} scores={scores} notes={over ? (last.won ? ['Winner', 'Finished'] : ['Finished', 'Winner']) : ['', '']} />
        <h1 className="title" aria-live="polite">{over ? `${last.won ? me : them} won` : turnTitle(last, me, them)}</h1>
        <LookReveal turn={last} names={names} />
        <p className="text-lg font-bold">{over && `${turnTitle(last, me, them).replace(/!$/, '')}. `}{roundNews(last, me, them)}</p>
        {over ? (
          <>
            <LookRounds turns={turns} names={names} />
            <AfterPractice type="LOOK" options={`?wins=${wins}`} invite={invite} onAgain={newGame}>
              <button className="btn-plain" onClick={() => setRival(null)}>Change opponent or length</button>
            </AfterPractice>
          </>
        ) : <button className="btn" onClick={() => setShowing(false)}>{last.roundOver ? 'Next round' : 'Next turn'}</button>}
      </>
    );
  }

  const picking = held ? 1 : 0;
  const point = iPoint === (picking === 0);
  const other = names[1 - picking];
  return (
    <>
      <Scores names={names} scores={scores} notes={[held ? 'Locked in' : iPoint ? 'Pointing' : 'Looking', iPoint ? 'Looking' : 'Pointing']} />
      {held && !passed ? (
        <>
          <h1 className="title">Pass the phone to Player 2</h1>
          <p className="text-lg">Player 1 is locked in. No peeking.</p>
          <button className="btn" onClick={() => setPassed(true)}>I am Player 2</button>
        </>
      ) : (
        <>
          <h1 className="text-2xl font-black" aria-live="polite">
            {friend && `${names[picking]}: `}{point ? 'Point' : 'Look'} where {friend ? other : 'the computer'} {point ? 'will look' : 'will not point'}
          </h1>
          <DirectionPad key={`${turns.length}-${picking}`} point={point} onPick={pick} />
          {roundSoFar(last, me, them) && <p className="text-lg font-bold">{roundSoFar(last, me, them)}</p>}
          <p className="text-[15px] font-semibold">Nothing is at stake and there is no clock, so take your time.</p>
        </>
      )}
    </>
  );
}
