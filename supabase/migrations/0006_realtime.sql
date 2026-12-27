-- ============================================================================
-- Play4Stakes Phase 2 — 0006_realtime.sql   (run after 0005)
-- Lets open tabs hear about changes the moment they happen. Safe to re-run.
-- ============================================================================
do $$
declare t text;
begin
  foreach t in array array['challenges','connect4_matches','wallets'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
