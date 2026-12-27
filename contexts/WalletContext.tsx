'use client';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getBalance, topUpCoins } from '@/services/wallet.service';
import { supabase } from '@/lib/supabase';
import { useAuth } from './AuthContext';

type WalletContextValue = {
  /** null until it has loaded */
  balance: number | null;
  refresh: () => Promise<void>;
  /** Adds 500 free coins. Throws with a plain message if it fails. */
  topUp: () => Promise<void>;
};

const WalletContext = createContext<WalletContextValue>({
  balance: null,
  refresh: async () => {},
  topUp: async () => {},
});

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const { uid } = useAuth();
  const [balance, setBalance] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    if (!uid) { setBalance(null); return; }
    try { setBalance(await getBalance(uid)); } catch { /* keep the last known balance */ }
  }, [uid]);

  const topUp = useCallback(async () => { setBalance(await topUpCoins()); }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    if (!uid) return;
    const channel = supabase
      .channel(`p4s:wallet:${uid}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'wallets', filter: `user_id=eq.${uid}` },
        payload => {
          const next = (payload.new as { balance?: number | string }).balance;
          if (next != null) setBalance(Number(next));
        },
      )
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [uid]);

  return <WalletContext.Provider value={{ balance, refresh, topUp }}>{children}</WalletContext.Provider>;
}

export function useWallet() { return useContext(WalletContext); }
