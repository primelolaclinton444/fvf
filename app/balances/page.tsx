'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useWallet } from '@/contexts/WalletContext';
import { ErrorNote, Screen } from '@/components/ui/Screen';
import { getDisplayName, setDisplayName } from '@/services/wallet.service';
import { loginPath } from '@/lib/paths';

export default function BalancesPage() {
  const { authed, uid, loading, signOut } = useAuth();
  const { balance, topUp } = useWallet();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [name, setName] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => { if (!loading && !authed) router.replace(loginPath('/balances')); }, [loading, authed, router]);
  useEffect(() => { if (uid) void getDisplayName(uid).then(setName); }, [uid]);

  const run = async (job: () => Promise<void>) => {
    setErr(''); setBusy(true);
    try { await job(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <Screen back="/">
      <h1 className="title">Your balances</h1>
      <ErrorNote>{err}</ErrorNote>

      <section className="mode-coins flex flex-col gap-2.5 rounded-2xl bg-ground p-[18px] text-ink">
        <h2 className="font-extrabold">Play coins</h2>
        <div className="title text-[42px]">{balance === null ? '…' : balance.toLocaleString('en-US')}</div>
        <p className="text-[15px]">For fun only. Coins cannot be bought, sold or turned into money.</p>
        <button className="btn" disabled={busy || !authed} onClick={() => run(topUp)}>Add 500 free coins</button>
      </section>

      <section className="mode-live flex flex-col gap-2.5 rounded-2xl bg-ground p-[18px] text-ink">
        <h2 className="font-extrabold">Real money</h2>
        <p className="text-quiet">Coming soon, with Live mode.</p>
      </section>

      <form className="panel flex flex-col gap-2" onSubmit={e => { e.preventDefault(); void run(async () => { setName(await setDisplayName(name)); setSaved(true); }); }}>
        <label htmlFor="name" className="font-extrabold">Your name</label>
        <p className="text-[15px] text-quiet">Friends see this when you challenge them.</p>
        <input id="name" value={name} maxLength={20} onChange={e => { setName(e.target.value); setSaved(false); }} className="field" />
        <button className="btn" disabled={busy || !name.trim()}>{saved ? 'Saved' : 'Save name'}</button>
      </form>

      <button className="btn-plain" onClick={async () => { await signOut(); router.push('/'); }}>Log out</button>
    </Screen>
  );
}
