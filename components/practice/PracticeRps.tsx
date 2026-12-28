'use client';
import { useState } from 'react';
import { AfterPractice } from '@/components/practice/AfterPractice';
import { PickButtons, Reveal, RoundList, Scores } from '@/components/play/RpsTable';
import { WinsPicker } from '@/components/ui/Pickers';
import { beats, PICKS, reason, winsRule, type Round } from '@/lib/rps';
import type { RpsPick } from '@/types/challenge';

export function PracticeRps({ invite, startWins }: { invite: string | null; startWins: number }) {
  const [wins, setWins] = useState(startWins);
  const [rival, setRival] = useState<'computer' | 'friend' | null>(null);
  const [rounds, setRounds] = useState<Round[]>([]);
  /** Player 1's hidden pick, while the phone goes to player 2. */
  const [held, setHeld] = useState<RpsPick | null>(null);
  const [passed, setPassed] = useState(false);
  const [showing, setShowing] = useState(false);

  const newGame = () => { setRounds([]); setHeld(null); setPassed(false); setShowing(false); };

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
  const scores: [number, number] = [rounds.filter(r => r.won === true).length, rounds.filter(r => r.won === false).length];
  const over = Math.max(...scores) >= wins;
  const last = rounds[rounds.length - 1];

  const finish = (mine: RpsPick, theirs: RpsPick) => {
    setRounds([...rounds, { mine, theirs, won: beats(mine, theirs) }]);
    setHeld(null); setPassed(false); setShowing(true);
  };
  const pick = (choice: RpsPick) => {
    if (!friend) finish(choice, PICKS[Math.floor(Math.random() * PICKS.length)]);
    else if (held) finish(held, choice);
    else setHeld(choice);
  };

  if (showing) {
    const winner = last.won === null ? null : names[last.won ? 0 : 1];
    return (
      <>
        <Scores names={names} scores={scores} notes={over ? (last.won ? ['Winner', 'Finished'] : ['Finished', 'Winner']) : ['', '']} />
        <h1 className="title" aria-live="polite">{!winner ? 'No winner, play again' : `${winner} won${over ? '' : ' the round'}`}</h1>
        <Reveal round={last} names={names} />
        <p className="text-lg font-bold">{last.won === null && friend ? 'You both picked the same.' : reason(last, names[1])}</p>
        {over ? (
          <>
            {rounds.length > 1 && <RoundList rounds={rounds} names={names} />}
            <AfterPractice type="RPS" options={`?wins=${wins}`} invite={invite} onAgain={newGame}>
              <button className="btn-plain" onClick={() => setRival(null)}>Change opponent or length</button>
            </AfterPractice>
          </>
        ) : <button className="btn" onClick={() => setShowing(false)}>Next round</button>}
      </>
    );
  }

  return (
    <>
      <Scores names={names} scores={scores} notes={friend ? (held ? ['Locked in', 'Picking'] : ['Picking', 'Waiting']) : ['Picking', 'Ready']} />
      {held && !passed ? (
        <>
          <h1 className="title">Pass the phone to Player 2</h1>
          <p className="text-lg">Player 1 is locked in. No peeking.</p>
          <button className="btn" onClick={() => setPassed(true)}>I am Player 2</button>
        </>
      ) : (
        <>
          <h1 className="text-2xl font-black" aria-live="polite">{!friend ? 'Make your pick' : `${names[held ? 1 : 0]}, make your pick`}</h1>
          <PickButtons key={held ? 2 : 1} onPick={pick} />
          <p className="text-[15px] font-semibold">Nothing is at stake and there is no clock, so take your time.</p>
        </>
      )}
    </>
  );
}
