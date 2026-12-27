-- ============================================================================
-- Play4Stakes — 0009_coins_mode.sql   (run after 0008)
-- Paste the whole file into Supabase → SQL Editor → New query → Run.
-- Safe to re-run. It either applies completely or changes nothing.
--
-- What it does
--   • Closes the hole that let any signed-in player call the internal money and
--     winner functions directly.
--   • Refunds every unfinished match made under the old rules, once.
--   • Moves the game rules into the database, so the three Edge Functions
--     (match-start, submit-async, connect4-move) are no longer used.
--   • Number games: the creator plays first, then shares the link.
--   • Connect 4: one Ready step, a coin toss, and refunds if a match never starts.
--   • Adds free top-ups, display names, cancelling and rematches.
-- ============================================================================
begin;

-- ─── Columns and tables ──────────────────────────────────────────────────────
alter table profiles add column if not exists display_name text;

alter table challenges
  add column if not exists rules                    int  not null default 1,  -- 2 = made under this file
  add column if not exists creator_done             bool not null default false,
  add column if not exists opponent_done            bool not null default false,
  add column if not exists creator_result_final_ms  numeric,  -- filled in at settlement only
  add column if not exists opponent_result_final_ms numeric,
  add column if not exists first_player_id          uuid,
  add column if not exists rematch_of               text;
create index if not exists ch_rematch_idx on challenges(rematch_of) where rematch_of is not null;

-- The board is secret until a player's clock starts, so it lives in its own
-- table that no client role can read.
create table if not exists challenge_boards (
  challenge_code text primary key references challenges(code) on delete cascade,
  grid           int[] not null,
  targets        int[]
);
alter table challenge_boards enable row level security;
revoke all on challenge_boards from public, anon, authenticated;

create table if not exists match_starts (
  challenge_code text not null references challenges(code) on delete cascade,
  player_id      uuid not null references profiles(id),
  started_at     timestamptz not null default now(),
  primary key (challenge_code, player_id)
);
alter table match_starts enable row level security;

-- ─── Remove the old functions, whatever version is installed ─────────────────
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and p.proname in (
         'wallet_apply','create_challenge','accept_challenge','enter_match','connect4_ready',
         'settle_challenge','resolve_async','record_async_result','record_connect4_move',
         'issue_match_start','adjudicate','adjudicate_all',
         'top_up_coins','set_display_name','get_invite','cancel_challenge','start_run',
         'finish_run','set_ready','play_connect4','connect4_wins','match_view','my_matches')
  loop
    execute 'drop function ' || f;
  end loop;
end $$;

-- ─── Money ───────────────────────────────────────────────────────────────────
create function wallet_apply(p_user uuid, p_delta bigint, p_reason text, p_code text)
returns void language plpgsql security definer set search_path = public as $$
declare v_balance bigint;
begin
  select balance into v_balance from wallets where user_id = p_user for update;
  if not found then raise exception 'WALLET_NOT_FOUND'; end if;
  if v_balance + p_delta < 0 then raise exception 'INSUFFICIENT_COINS'; end if;
  update wallets set balance = balance + p_delta, updated_at = now() where user_id = p_user;
  insert into wallet_ledger(user_id, delta, reason, challenge_code)
    values (p_user, p_delta, p_reason, p_code);
end $$;

-- Pays out or refunds a challenge exactly once.
-- WIN | FORFEIT pay the winner. Everything else returns both stakes, no fee.
create function settle_challenge(p_code text, p_winner uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare v_ch challenges; v_pot bigint; v_fee bigint := 0; v_dev bigint := 0; v_win bigint := 0;
begin
  select * into v_ch from challenges where code = p_code for update;
  if v_ch.settled then return; end if;

  v_pot := coalesce(v_ch.escrowed_creator,0) + coalesce(v_ch.escrowed_opponent,0);

  if p_reason in ('WIN','FORFEIT') then
    v_fee := (v_pot * (v_ch.fee_dev_pct + v_ch.fee_protocol_pct)) / 100;
    v_dev := (v_pot * v_ch.fee_dev_pct) / 100;
    v_win := v_pot - v_fee;
    perform wallet_apply(p_winner, v_win, 'WINNINGS', p_code);
    if v_dev > 0 then
      perform wallet_apply('00000000-0000-0000-0000-0000000000de', v_dev, 'DEV_FEE', p_code);
    end if;
    if v_fee > v_dev then
      perform wallet_apply('00000000-0000-0000-0000-0000000000b0', v_fee - v_dev, 'PROTOCOL_FEE', p_code);
    end if;
  else
    if coalesce(v_ch.escrowed_creator,0) > 0 then
      perform wallet_apply(v_ch.creator_id, v_ch.escrowed_creator, 'REFUND', p_code);
    end if;
    if coalesce(v_ch.escrowed_opponent,0) > 0 then
      perform wallet_apply(v_ch.opponent_id, v_ch.escrowed_opponent, 'REFUND', p_code);
    end if;
  end if;

  update challenges set
    settled = true,
    status = (case p_reason
      when 'REFUND'         then 'CREATOR_REFUNDED'
      when 'CANCELLED'      then 'CREATOR_REFUNDED'
      when 'NO_SHOW_REFUND' then 'BOTH_REFUNDED'
      else 'SETTLED' end)::challenge_status,
    phase = case when game_type = 'CONNECT4' then 'COMPLETE' else phase end,
    winner_id = p_winner,
    result_type = p_reason,
    forfeit_id = case when p_reason = 'FORFEIT'
      then (case when p_winner = creator_id then opponent_id else creator_id end) end,
    creator_result_final_ms = (select final_ms from async_results
      where challenge_code = p_code and player_id = v_ch.creator_id),
    opponent_result_final_ms = (select final_ms from async_results
      where challenge_code = p_code and player_id = v_ch.opponent_id),
    settlement_tx_id = 'settle_' || p_code,
    settlement_snapshot = jsonb_build_object(
      'pot', v_pot, 'winnerAmount', v_win, 'developerAmount', v_dev,
      'protocolAmount', v_fee - v_dev, 'winnerUid', p_winner, 'reason', p_reason,
      'finalizedAt', (extract(epoch from now()) * 1000)::bigint)
   where code = p_code;
end $$;

-- Free play coins, 500 at a time.
create function top_up_coins()
returns bigint language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_balance bigint;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select balance into v_balance from wallets where user_id = v_uid for update;
  if v_balance >= 100000 then raise exception 'TOP_UP_LIMIT'; end if;
  perform wallet_apply(v_uid, 500, 'TOP_UP', null);
  return v_balance + 500;
end $$;

-- ─── Names ───────────────────────────────────────────────────────────────────
create or replace function handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, handle, display_name)
    values (new.id, 'p_' || replace(new.id::text, '-', ''),
            nullif(left(trim(coalesce(new.raw_user_meta_data->>'display_name', '')), 20), ''))
    on conflict (id) do nothing;
  insert into public.wallets(user_id, balance)
    values (new.id, 1000)
    on conflict (user_id) do nothing;
  return new;
end $$;

create function set_display_name(p_name text)
returns text language plpgsql security definer set search_path = public as $$
declare v_name text := trim(coalesce(p_name, ''));
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if char_length(v_name) not between 1 and 20 then raise exception 'INVALID_NAME'; end if;
  update profiles set display_name = v_name where id = auth.uid();
  return v_name;
end $$;

-- ─── Create, cancel, invite, accept ──────────────────────────────────────────
create function create_challenge(p_game game_type, p_stake bigint, p_rematch_of text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_uid    uuid := auth.uid();
  v_c4     bool := p_game = 'CONNECT4';
  v_code   text := upper(substr(md5(gen_random_uuid()::text), 1, 8));
  v_old    challenges;
  v_target uuid;
  v_first  uuid;
  v_grid   int[];
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_stake is null or p_stake < 1 then raise exception 'INVALID_STAKE'; end if;

  if (select count(*) from wallet_ledger where user_id = v_uid and reason = 'CHALLENGE_FUND'
        and created_at > now() - interval '5 minutes') >= 20 then
    raise exception 'RATE_LIMIT';
  end if;

  if p_rematch_of is not null then
    -- Lock the finished match so two simultaneous rematch taps make one match.
    select * into v_old from challenges where code = upper(p_rematch_of) for update;
    if not found or not v_old.settled or v_old.opponent_id is null
       or v_uid not in (v_old.creator_id, v_old.opponent_id) then
      raise exception 'CHALLENGE_NOT_FOUND';
    end if;
    if exists (select 1 from challenges where rematch_of = v_old.code and not settled) then
      raise exception 'REMATCH_EXISTS';
    end if;
    v_target := case when v_uid = v_old.creator_id then v_old.opponent_id else v_old.creator_id end;
    if v_old.first_player_id is not null then
      v_first := case when v_old.first_player_id = v_uid then v_target else v_uid end;
    end if;
  end if;

  perform wallet_apply(v_uid, -p_stake, 'CHALLENGE_FUND', v_code);

  insert into challenges(code, game_type, seed, stake, status, creator_id, target_opponent_id,
      escrowed_creator, expires_at, mode, phase, ready_creator, ready_opponent, turn_number,
      rules, rematch_of, first_player_id)
    values (v_code, p_game, '', p_stake, 'AWAITING_OPPONENT', v_uid, v_target, p_stake,
      now() + case when v_c4 then interval '30 minutes' else interval '24 hours' end,
      case when v_c4 then 'SYNC' else 'ASYNC' end,
      case when v_c4 then 'WAITING_READY' end, false, false, 0,
      2, v_old.code, v_first);

  if v_c4 then
    insert into connect4_matches(challenge_code, board_state, phase)
      values (v_code, array_fill(0, array[42])::smallint[], 'WAITING_READY');
  else
    select array_agg(n order by gen_random_uuid()) into v_grid from generate_series(1,25) n;
    insert into challenge_boards(challenge_code, grid, targets) values (v_code, v_grid,
      case when p_game = 'SCOUT' then
        (select array_agg(n) from (select n from generate_series(1,25) n
                                    order by gen_random_uuid() limit 5) t) end);
  end if;
  return v_code;
end $$;

create function cancel_challenge(p_code text)
returns void language plpgsql security definer set search_path = public as $$
declare v_ch challenges;
begin
  select * into v_ch from challenges where code = upper(p_code) for update;
  if not found or v_ch.creator_id is distinct from auth.uid() then raise exception 'CHALLENGE_NOT_FOUND'; end if;
  if v_ch.status <> 'AWAITING_OPPONENT' then raise exception 'CHALLENGE_ALREADY_ACCEPTED'; end if;
  perform settle_challenge(v_ch.code, null, 'CANCELLED');
end $$;

-- What a person sees when they open an invite link, signed in or not.
create function get_invite(p_code text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'code', c.code, 'gameType', c.game_type, 'stake', c.stake,
    'creatorName', coalesce(p.display_name, 'A friend'),
    'secondsLeft', greatest(0, extract(epoch from c.expires_at - now())),
    'state', case
      when auth.uid() in (c.creator_id, c.opponent_id) then 'YOURS'
      when c.target_opponent_id is not null and c.target_opponent_id is distinct from auth.uid()
           and auth.uid() is not null then 'TAKEN'
      when c.settled and c.opponent_id is null then 'CLOSED'
      when c.status <> 'AWAITING_OPPONENT' then 'TAKEN'
      when now() > c.expires_at then 'CLOSED'
      when c.game_type <> 'CONNECT4' and not c.creator_done then 'NOT_READY'
      else 'OPEN' end)
  from challenges c left join profiles p on p.id = c.creator_id
  where c.code = upper(p_code) and c.rules = 2;
$$;

create function accept_challenge(p_code text)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_ch challenges;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if (select count(*) from wallet_ledger where user_id = v_uid and reason = 'CHALLENGE_FUND'
        and created_at > now() - interval '5 minutes') >= 30 then
    raise exception 'RATE_LIMIT';
  end if;

  select * into v_ch from challenges where code = upper(p_code) for update;
  if not found or v_ch.rules <> 2 then raise exception 'CHALLENGE_NOT_FOUND'; end if;
  if v_ch.creator_id = v_uid      then raise exception 'CANNOT_ACCEPT_OWN_CHALLENGE'; end if;
  if v_ch.status <> 'AWAITING_OPPONENT' then raise exception 'CHALLENGE_ALREADY_ACCEPTED'; end if;
  if now() > v_ch.expires_at      then raise exception 'CHALLENGE_EXPIRED'; end if;
  if v_ch.target_opponent_id is not null and v_ch.target_opponent_id <> v_uid then
    raise exception 'NOT_INVITED';
  end if;
  if v_ch.game_type <> 'CONNECT4' and not v_ch.creator_done then raise exception 'CREATOR_NOT_FINISHED'; end if;

  perform wallet_apply(v_uid, -v_ch.stake, 'CHALLENGE_FUND', v_ch.code);

  if v_ch.game_type = 'CONNECT4' then
    update challenges set opponent_id = v_uid, escrowed_opponent = stake, status = 'FULLY_FUNDED',
      ready_deadline_at = now() + interval '3 minutes'
     where code = v_ch.code;
  else
    update challenges set opponent_id = v_uid, escrowed_opponent = stake, status = 'MATCH_ACTIVE',
      match_deadline_at = now() + interval '24 hours'
     where code = v_ch.code;
  end if;
end $$;

-- ─── Number games ────────────────────────────────────────────────────────────
-- Hands over the board and starts that player's clock. Asking again returns the
-- same board with the clock still running, so reloading never helps.
create function start_run(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_ch challenges; v_b challenge_boards; v_at timestamptz;
begin
  select * into v_ch from challenges where code = upper(p_code) for update;
  if not found or v_uid is null or v_ch.rules <> 2 or v_ch.game_type = 'CONNECT4'
     or v_uid not in (v_ch.creator_id, coalesce(v_ch.opponent_id, v_ch.creator_id)) then
    raise exception 'CHALLENGE_NOT_FOUND';
  end if;
  if (v_uid = v_ch.creator_id and v_ch.creator_done)
     or (v_uid = v_ch.opponent_id and v_ch.opponent_done) then raise exception 'ALREADY_PLAYED'; end if;
  if v_ch.settled
     or (v_uid = v_ch.creator_id  and now() > v_ch.expires_at)
     or (v_uid = v_ch.opponent_id and now() > v_ch.match_deadline_at) then
    raise exception 'CHALLENGE_EXPIRED';
  end if;

  insert into match_starts(challenge_code, player_id, started_at)
    values (v_ch.code, v_uid, clock_timestamp()) on conflict do nothing;
  select started_at into v_at from match_starts where challenge_code = v_ch.code and player_id = v_uid;
  select * into v_b from challenge_boards where challenge_code = v_ch.code;
  return jsonb_build_object('grid', v_b.grid, 'targets', v_b.targets,
    'elapsedMs', greatest(0, extract(epoch from clock_timestamp() - v_at) * 1000));
end $$;

-- The server times every run. A player's own clock is only trusted to take off
-- the network delay, and never more than one second of it.
create function finish_run(p_code text, p_taps int[], p_client_ms numeric)
returns numeric language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_ch challenges; v_b challenge_boards; v_at timestamptz;
  v_server numeric; v_ms numeric; v_want int[]; v_a numeric;
begin
  select * into v_ch from challenges where code = upper(p_code) for update;
  if not found or v_uid is null or v_ch.rules <> 2 or v_ch.game_type = 'CONNECT4'
     or v_uid not in (v_ch.creator_id, coalesce(v_ch.opponent_id, v_ch.creator_id)) then
    raise exception 'CHALLENGE_NOT_FOUND';
  end if;
  if (v_uid = v_ch.creator_id and v_ch.creator_done)
     or (v_uid = v_ch.opponent_id and v_ch.opponent_done) then raise exception 'ALREADY_PLAYED'; end if;
  if v_ch.settled
     or (v_uid = v_ch.creator_id  and now() > v_ch.expires_at)
     or (v_uid = v_ch.opponent_id and now() > v_ch.match_deadline_at) then
    raise exception 'CHALLENGE_EXPIRED';
  end if;

  select started_at into v_at from match_starts where challenge_code = v_ch.code and player_id = v_uid;
  if not found then raise exception 'RUN_NOT_STARTED'; end if;
  v_server := extract(epoch from clock_timestamp() - v_at) * 1000;

  select * into v_b from challenge_boards where challenge_code = v_ch.code;
  if v_ch.game_type = 'SCOUT' then
    if p_taps is null or cardinality(p_taps) <> 5
       or (select array_agg(t order by t) from unnest(p_taps) t)
          is distinct from (select array_agg(t order by t) from unnest(v_b.targets) t) then
      raise exception 'INVALID_RUN';
    end if;
  else
    select array_agg(n order by case when v_ch.game_type = 'UP' then n else -n end)
      into v_want from generate_series(1,25) n;
    if p_taps is distinct from v_want then raise exception 'INVALID_RUN'; end if;
  end if;

  v_ms := round(least(v_server, greatest(coalesce(p_client_ms, v_server), v_server - 1000)));
  -- Faster than any person can tap.
  if v_ms < (case when v_ch.game_type = 'SCOUT' then 500 else 3000 end) then
    raise exception 'IMPLAUSIBLE_TIME';
  end if;

  insert into async_results(challenge_code, player_id, moves, final_ms, finished_at)
    values (v_ch.code, v_uid, to_jsonb(p_taps), v_ms, now());

  if v_uid = v_ch.creator_id then
    update challenges set creator_done = true where code = v_ch.code;
  else
    update challenges set opponent_done = true where code = v_ch.code;
    select final_ms into v_a from async_results where challenge_code = v_ch.code and player_id = v_ch.creator_id;
    if    v_a < v_ms then perform settle_challenge(v_ch.code, v_ch.creator_id,  'WIN');
    elsif v_ms < v_a then perform settle_challenge(v_ch.code, v_ch.opponent_id, 'WIN');
    else                  perform settle_challenge(v_ch.code, null, 'DRAW');
    end if;
  end if;
  return v_ms;
end $$;

-- ─── Connect 4 ───────────────────────────────────────────────────────────────
-- Board cells run left to right from the bottom row. 1 = creator, 2 = opponent.
create function connect4_wins(b smallint[], p int)
returns bool language sql immutable set search_path = public as $$
  select exists (
    select 1
    from generate_series(0,5) r, generate_series(0,6) c,
         (values (0,1),(1,0),(1,1),(1,-1)) d(dr,dc)
    where r + 3*dr <= 5 and c + 3*dc between 0 and 6
      and b[r*7+c+1] = p
      and b[(r+dr)*7+c+dc+1] = p
      and b[(r+2*dr)*7+c+2*dc+1] = p
      and b[(r+3*dr)*7+c+3*dc+1] = p);
$$;

create function set_ready(p_code text)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_ch challenges; v_first uuid;
begin
  select * into v_ch from challenges where code = upper(p_code) for update;
  if not found or v_uid is null or v_ch.rules <> 2
     or v_uid not in (v_ch.creator_id, coalesce(v_ch.opponent_id, v_ch.creator_id)) then
    raise exception 'CHALLENGE_NOT_FOUND';
  end if;
  if v_ch.status <> 'FULLY_FUNDED' then return; end if;  -- already started or over
  if now() > v_ch.ready_deadline_at then raise exception 'CHALLENGE_EXPIRED'; end if;

  update challenges set
    ready_creator  = ready_creator  or v_uid = creator_id,
    ready_opponent = ready_opponent or v_uid = opponent_id
   where code = v_ch.code returning * into v_ch;

  if v_ch.ready_creator and v_ch.ready_opponent then
    v_first := coalesce(v_ch.first_player_id,
      case when random() < 0.5 then v_ch.creator_id else v_ch.opponent_id end);
    update challenges set status = 'MATCH_ACTIVE', phase = 'IN_PROGRESS', first_player_id = v_first,
      current_turn_id = v_first, turn_number = 1,
      turn_deadline_at = now() + interval '34 seconds'   -- 30, plus the coin toss screen
     where code = v_ch.code;
    update connect4_matches set phase = 'IN_PROGRESS', started_at = now() where challenge_code = v_ch.code;
  end if;
end $$;

create function play_connect4(p_code text, p_col int)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_ch challenges; v_b smallint[]; v_me int; v_i int; v_won bool; v_full bool;
begin
  select * into v_ch from challenges where code = upper(p_code) for update;
  if not found or v_uid is null or v_ch.rules <> 2 then raise exception 'CHALLENGE_NOT_FOUND'; end if;
  if v_ch.phase is distinct from 'IN_PROGRESS' or v_ch.settled then raise exception 'MATCH_NOT_ACTIVE'; end if;
  if v_ch.current_turn_id is distinct from v_uid then raise exception 'NOT_YOUR_TURN'; end if;
  if now() > v_ch.turn_deadline_at then raise exception 'OUT_OF_TIME'; end if;
  if p_col is null or p_col not between 0 and 6 then raise exception 'INVALID_MOVE'; end if;

  select board_state into v_b from connect4_matches where challenge_code = v_ch.code for update;
  select min(r) into v_i from generate_series(0,5) r where v_b[r*7 + p_col + 1] = 0;
  if v_i is null then raise exception 'COLUMN_FULL'; end if;

  v_me := case when v_uid = v_ch.creator_id then 1 else 2 end;
  v_b[v_i*7 + p_col + 1] := v_me;
  v_won := connect4_wins(v_b, v_me);
  v_full := not (0 = any(v_b));

  insert into connect4_moves(challenge_code, move_index, actor_id, col)
    values (v_ch.code, v_ch.turn_number - 1, v_uid, p_col);
  update connect4_matches set board_state = v_b,
    phase = case when v_won or v_full then 'COMPLETE' else phase end,
    ended_at = case when v_won or v_full then now() end
   where challenge_code = v_ch.code;

  if v_won then
    perform settle_challenge(v_ch.code, v_uid, 'WIN');
  elsif v_full then
    perform settle_challenge(v_ch.code, null, 'DRAW');
  else
    update challenges set turn_number = turn_number + 1, turn_deadline_at = now() + interval '30 seconds',
      current_turn_id = case when v_uid = creator_id then opponent_id else creator_id end
     where code = v_ch.code;
  end if;
end $$;

-- ─── Deadlines ───────────────────────────────────────────────────────────────
create function adjudicate(p_code text)
returns void language plpgsql security definer set search_path = public as $$
declare v_ch challenges;
begin
  select * into v_ch from challenges where code = upper(p_code) for update;
  if not found or v_ch.settled then return; end if;

  if v_ch.status = 'AWAITING_OPPONENT' and now() > v_ch.expires_at then
    perform settle_challenge(v_ch.code, null, 'REFUND');
  elsif v_ch.status = 'FULLY_FUNDED' and now() > v_ch.ready_deadline_at then
    perform settle_challenge(v_ch.code, null, 'NO_SHOW_REFUND');
  elsif v_ch.status = 'MATCH_ACTIVE' and v_ch.game_type <> 'CONNECT4' and now() > v_ch.match_deadline_at then
    perform settle_challenge(v_ch.code, v_ch.creator_id, 'FORFEIT');  -- the creator has always played
  elsif v_ch.phase = 'IN_PROGRESS' and now() > v_ch.turn_deadline_at then
    perform settle_challenge(v_ch.code,
      case when v_ch.current_turn_id = v_ch.creator_id then v_ch.opponent_id else v_ch.creator_id end, 'FORFEIT');
  end if;
end $$;

create function adjudicate_all()
returns void language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  for v_code in
    select code from challenges where not settled and (
      (status = 'AWAITING_OPPONENT' and now() > expires_at) or
      (status = 'FULLY_FUNDED'      and now() > ready_deadline_at) or
      (status = 'MATCH_ACTIVE'      and now() > coalesce(turn_deadline_at, match_deadline_at)))
  loop
    perform adjudicate(v_code);
  end loop;
end $$;

-- ─── What the screens read ───────────────────────────────────────────────────
create function match_view(p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_ch challenges; v_me_creator bool; v_other uuid;
begin
  select * into v_ch from challenges where code = upper(p_code);
  if not found or v_uid is null
     or v_uid not in (v_ch.creator_id, coalesce(v_ch.opponent_id, v_ch.creator_id)) then return null; end if;
  v_me_creator := v_uid = v_ch.creator_id;
  v_other := case when v_me_creator then coalesce(v_ch.opponent_id, v_ch.target_opponent_id) else v_ch.creator_id end;

  return jsonb_build_object(
    'code', v_ch.code, 'gameType', v_ch.game_type, 'stake', v_ch.stake, 'status', v_ch.status,
    'isCreator', v_me_creator,
    'isRematch', v_ch.target_opponent_id is not null,
    'friendName', (select coalesce(display_name, 'Your friend') from profiles where id = v_other),
    'serverNow', extract(epoch from clock_timestamp()) * 1000,
    'expiresAt', extract(epoch from v_ch.expires_at) * 1000,
    'readyDeadlineAt', extract(epoch from v_ch.ready_deadline_at) * 1000,
    'turnDeadlineAt', extract(epoch from v_ch.turn_deadline_at) * 1000,
    'matchDeadlineAt', extract(epoch from v_ch.match_deadline_at) * 1000,
    'myDone', case when v_me_creator then v_ch.creator_done else v_ch.opponent_done end,
    'myStarted', exists (select 1 from match_starts where challenge_code = v_ch.code and player_id = v_uid),
    'myMs', (select final_ms from async_results where challenge_code = v_ch.code and player_id = v_uid),
    'friendMs', case when v_me_creator then v_ch.opponent_result_final_ms else v_ch.creator_result_final_ms end,
    'myReady', case when v_me_creator then v_ch.ready_creator else v_ch.ready_opponent end,
    'friendReady', case when v_me_creator then v_ch.ready_opponent else v_ch.ready_creator end,
    'myTurn', v_ch.phase = 'IN_PROGRESS' and v_ch.current_turn_id = v_uid,
    'turnNumber', v_ch.turn_number,
    'board', (select board_state from connect4_matches where challenge_code = v_ch.code),
    'lastCol', (select col from connect4_moves where challenge_code = v_ch.code order by move_index desc limit 1),
    'settled', v_ch.settled, 'result', v_ch.result_type,
    'won', v_ch.winner_id is not null and v_ch.winner_id = v_uid,
    'payout', v_ch.settlement_snapshot,
    'rematch', (select jsonb_build_object('code', r.code, 'mine', r.creator_id = v_uid,
                  'open', r.game_type = 'CONNECT4' or r.creator_done, 'stake', r.stake)
                from challenges r where r.rematch_of = v_ch.code and not r.settled limit 1));
end $$;

create function my_matches()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(m order by m->>'createdAt' desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'code', c.code, 'gameType', c.game_type, 'stake', c.stake, 'status', c.status,
      'createdAt', c.created_at,
      'isCreator', c.creator_id = auth.uid(),
      'invited', c.opponent_id is null and c.target_opponent_id = auth.uid(),
      'friendName', (select display_name from profiles where id =
         case when c.creator_id = auth.uid() then coalesce(c.opponent_id, c.target_opponent_id) else c.creator_id end),
      'myDone', case when c.creator_id = auth.uid() then c.creator_done else c.opponent_done end,
      'myReady', case when c.creator_id = auth.uid() then c.ready_creator else c.ready_opponent end,
      'myTurn', c.phase = 'IN_PROGRESS' and c.current_turn_id = auth.uid(),
      'lapsed', now() > case c.status when 'AWAITING_OPPONENT' then c.expires_at
                  when 'FULLY_FUNDED' then c.ready_deadline_at
                  else coalesce(c.turn_deadline_at, c.match_deadline_at) end) m
    from challenges c
    where not c.settled and c.rules = 2 and auth.uid() is not null and (
      c.creator_id = auth.uid() or c.opponent_id = auth.uid()
      or (c.target_opponent_id = auth.uid() and c.status = 'AWAITING_OPPONENT'
          and (c.game_type = 'CONNECT4' or c.creator_done)))
  ) t;
$$;

-- ─── Who may call what ───────────────────────────────────────────────────────
-- Supabase lets every signed-in player call every new function by default, so
-- everything is closed first and then only the player-facing ones are opened.
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and p.proname in (
         'handle_new_user','wallet_apply','settle_challenge','top_up_coins','set_display_name',
         'create_challenge','cancel_challenge','get_invite','accept_challenge','start_run','finish_run',
         'connect4_wins','set_ready','play_connect4','adjudicate','adjudicate_all','match_view','my_matches')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;

grant execute on function get_invite(text) to anon, authenticated;
grant execute on function
  top_up_coins(), set_display_name(text), create_challenge(game_type,bigint,text), cancel_challenge(text),
  accept_challenge(text), start_run(text), finish_run(text,int[],numeric), set_ready(text),
  play_connect4(text,int), adjudicate(text), match_view(text), my_matches()
  to authenticated;

-- ─── Who may read what ───────────────────────────────────────────────────────
revoke insert, update, delete, truncate on
  profiles, wallets, wallet_ledger, challenges, connect4_matches, connect4_moves, async_results, match_starts
  from anon, authenticated;
grant select on profiles, wallets, wallet_ledger, challenges, connect4_matches, connect4_moves, async_results
  to authenticated;

drop policy if exists profiles_update on profiles;   -- names change through set_display_name

-- Invites are read through get_invite, so nobody can list strangers' challenges.
drop policy if exists ch_read on challenges;
create policy ch_read on challenges for select using (
  creator_id = auth.uid() or opponent_id = auth.uid()
  or (target_opponent_id = auth.uid() and status = 'AWAITING_OPPONENT'));

-- A friend's time stays hidden until the match is settled.
drop policy if exists ar_read on async_results;
create policy ar_read on async_results for select using (
  player_id = auth.uid()
  or exists (select 1 from challenges c where c.code = challenge_code and c.settled
       and auth.uid() in (c.creator_id, c.opponent_id)));

-- ─── Refund unfinished matches from the old rules (first run only) ───────────
do $$
declare v_code text; v_n int := 0;
begin
  for v_code in select code from challenges where rules = 1 and not settled loop
    perform settle_challenge(v_code, null,
      case when (select opponent_id from challenges where code = v_code) is null
           then 'REFUND' else 'NO_SHOW_REFUND' end);
    v_n := v_n + 1;
  end loop;
  raise notice 'Refunded % unfinished match(es) from the old rules.', v_n;
end $$;

-- ─── Live updates and the deadline timer ─────────────────────────────────────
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

do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise warning 'pg_cron is off. Turn it on in Database → Extensions, then run this file again.';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 'p4s-adjudicate') then
    perform cron.unschedule('p4s-adjudicate');
  end if;
  perform cron.schedule('p4s-adjudicate', '15 seconds', 'select public.adjudicate_all()');
end $$;

commit;
