/**
 * Live updates. The database announces changes to matches you are part of; the
 * handler then re-reads. Pages also poll, so a dropped connection only costs a
 * second or two.
 */
import { supabase } from './supabase';

function listen(tables: { table: string; filter?: string }[], onChange: () => void): () => void {
  const channel = supabase.channel(`p4s:${Math.random().toString(36).slice(2)}`);
  for (const t of tables) {
    channel.on('postgres_changes', { event: '*', schema: 'public', ...t }, () => onChange());
  }
  channel.subscribe();
  return () => { void supabase.removeChannel(channel); };
}

export const onMyMatchesChange = (onChange: () => void) => listen([{ table: 'challenges' }], onChange);

export const onMatchChange = (code: string, onChange: () => void) => listen([
  { table: 'challenges', filter: `code=eq.${code}` },
  { table: 'challenges', filter: `rematch_of=eq.${code}` },
  { table: 'connect4_matches', filter: `challenge_code=eq.${code}` },
], onChange);
