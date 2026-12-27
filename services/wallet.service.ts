import { supabase } from '@/lib/supabase';
import { plainError } from '@/lib/errors';

export async function getBalance(uid: string): Promise<number> {
  const { data, error } = await supabase.from('wallets').select('balance').eq('user_id', uid).maybeSingle();
  if (error) throw new Error(plainError(error.message));
  return Number(data?.balance ?? 0);
}

export async function topUpCoins(): Promise<number> {
  const { data, error } = await supabase.rpc('top_up_coins');
  if (error) throw new Error(plainError(error.message));
  return Number(data);
}

export async function getDisplayName(uid: string): Promise<string> {
  const { data } = await supabase.from('profiles').select('display_name').eq('id', uid).maybeSingle();
  return data?.display_name ?? '';
}

export async function setDisplayName(name: string): Promise<string> {
  const { data, error } = await supabase.rpc('set_display_name', { p_name: name });
  if (error) throw new Error(plainError(error.message));
  return data as string;
}
