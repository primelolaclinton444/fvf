-- ============================================================================
-- Play4Stakes — 0011_chess.sql   (run after 0009)
-- Paste the whole file into Supabase → SQL Editor → New query → Run.
-- This is all of chess in one file. It replaces 0010_chess.sql: run it whether or
-- not you ever ran that one.
-- Safe to re-run. It either applies completely or changes nothing.
-- Run it BEFORE the matching site update goes live. The older site keeps
-- working after it, and matches in progress keep the terms they started with.
-- If you ever run 0009 again, run this file again straight after it.
--
-- What it does
--   • Adds Chess: a live match with a clock for each move, or one for the whole game.
--   • Checks every chess move in the database, and ends the game on checkmate,
--     a draw, a resignation or a clock that runs out.
--   • Lets players agree to a draw. A chess draw returns both stakes minus the fee.
--   • Updates the shared match functions so "live game" no longer means only
--     Connect 4. The other four games play exactly as before.
-- ============================================================================
begin;

-- A new enum value cannot be used until this commits, so the SQL functions below
-- look at challenges.mode ('SYNC' or 'ASYNC') and never name 'CHESS' directly.
alter type game_type add value if not exists 'CHESS';

-- Chess only. A match has either move_seconds or clock_seconds.
alter table challenges
  add column if not exists move_seconds      int,
  add column if not exists clock_seconds     int,                          -- each player's time for the whole game
  add column if not exists increment_seconds int  not null default 0,      -- added back after every move
  add column if not exists draw_fee          bool not null default false;  -- whether a draw costs the usual fee

-- Squares run a1, b1 … h1, a2 … h8. Capitals are white, '.' is empty.
-- challenges.first_player_id plays white.
create table if not exists chess_matches (
  challenge_code text primary key references challenges(code) on delete cascade,
  board      text not null default 'RNBQKBNRPPPPPPPP................................pppppppprnbqkbnr',
  castling   text not null default 'KQkq',
  ep         int,                             -- square a pawn can be captured on in passing
  quiet      int  not null default 0,         -- half-moves since a capture or pawn move
  seen       text[] not null                  -- positions since then, to spot repetition
    default array['RNBQKBNRPPPPPPPP................................pppppppprnbqkbnr false KQkq'],
  ended_by   text,                            -- null when a clock ran out
  started_at timestamptz,
  ended_at   timestamptz
);
create table if not exists chess_moves (
  challenge_code text not null references challenges(code) on delete cascade,
  move_index     int  not null,
  actor_id       uuid not null,
  from_sq        int  not null,
  to_sq          int  not null,
  promotion      text,
  created_at     timestamptz not null default now(),
  primary key (challenge_code, move_index)
);
alter table chess_matches
  add column if not exists white_ms        numeric,  -- time left when that side last moved; whole-game clocks only
  add column if not exists black_ms        numeric,
  add column if not exists draw_offered_by uuid,     -- an offer that is still open
  add column if not exists white_offer_at  int,      -- turn number of each side's latest offer
  add column if not exists black_offer_at  int;
-- Players read these through match_view only.
alter table chess_matches enable row level security;
alter table chess_moves   enable row level security;
revoke all on chess_matches, chess_moves from public, anon, authenticated;

-- ─── Chess rules ─────────────────────────────────────────────────────────────
-- lib/chess.ts holds the same rules for the screens. Change both together.

-- Whether the piece on p_from attacks p_to, ignoring whose piece is there.
create or replace function chess_attacks(b text, p_from int, p_to int)
returns bool language plpgsql immutable set search_path = public as $$
declare
  v_piece text := substr(b, p_from + 1, 1);
  dx int := p_to % 8 - p_from % 8;
  dy int := p_to / 8 - p_from / 8;
  v_step int; v_sq int;
begin
  if p_from = p_to then return false; end if;
  case v_piece
    when '.' then return false;
    when 'P' then return dy = 1  and abs(dx) = 1;
    when 'p' then return dy = -1 and abs(dx) = 1;
    when 'N', 'n' then return abs(dx * dy) = 2;
    when 'K', 'k' then return greatest(abs(dx), abs(dy)) = 1;
    when 'B', 'b' then if abs(dx) <> abs(dy) then return false; end if;
    when 'R', 'r' then if dx <> 0 and dy <> 0 then return false; end if;
    else if abs(dx) <> abs(dy) and dx <> 0 and dy <> 0 then return false; end if;
  end case;
  v_step := sign(dx) + 8 * sign(dy);
  v_sq := p_from + v_step;
  while v_sq <> p_to loop
    if substr(b, v_sq + 1, 1) <> '.' then return false; end if;
    v_sq := v_sq + v_step;
  end loop;
  return true;
end $$;

-- Whether any white (or black) piece attacks a square.
create or replace function chess_attacked(b text, p_sq int, p_by_white bool)
returns bool language plpgsql immutable set search_path = public as $$
begin
  for i in 0..63 loop
    if strpos(case when p_by_white then 'PNBRQK' else 'pnbrqk' end, substr(b, i + 1, 1)) > 0
       and chess_attacks(b, i, p_sq) then return true; end if;
  end loop;
  return false;
end $$;

create or replace function chess_in_check(b text, p_white bool)
returns bool language sql immutable set search_path = public as $$
  select chess_attacked(b, strpos(b, case when p_white then 'K' else 'k' end) - 1, not p_white);
$$;

-- The board after a move, including castling, capturing in passing and promotion.
create or replace function chess_apply(b text, p_from int, p_to int, p_promotion text)
returns text language plpgsql immutable set search_path = public as $$
declare v_piece text := substr(b, p_from + 1, 1); v_target text := substr(b, p_to + 1, 1);
begin
  if v_piece in ('K', 'k') and abs(p_to - p_from) = 2 then           -- the rook jumps over
    b := overlay(b placing '.' from (case when p_to > p_from then p_from + 3 else p_from - 4 end) + 1 for 1);
    b := overlay(b placing (case when v_piece = 'K' then 'R' else 'r' end) from (p_from + p_to) / 2 + 1 for 1);
  elsif v_piece in ('P', 'p') and p_from % 8 <> p_to % 8 and v_target = '.' then
    b := overlay(b placing '.' from (p_from / 8) * 8 + p_to % 8 + 1 for 1);
  elsif v_piece = 'P' and p_to / 8 = 7 then v_piece := upper(p_promotion);
  elsif v_piece = 'p' and p_to / 8 = 0 then v_piece := lower(p_promotion);
  end if;
  b := overlay(b placing '.' from p_from + 1 for 1);
  return overlay(b placing v_piece from p_to + 1 for 1);
end $$;

-- Whether the piece on p_from may move to p_to. The caller checks whose turn it is.
create or replace function chess_legal(b text, p_castling text, p_ep int, p_from int, p_to int)
returns bool language plpgsql immutable set search_path = public as $$
declare
  v_piece  text := substr(b, p_from + 1, 1);
  v_target text := substr(b, p_to + 1, 1);
  v_white  bool := strpos('PNBRQK', v_piece) > 0;
  v_ahead  int  := case when v_white then 8 else -8 end;
  v_ok     bool;
begin
  if v_piece = '.' or (v_target <> '.' and (strpos('PNBRQK', v_target) > 0) = v_white) then return false; end if;

  if v_piece in ('P', 'p') and p_from % 8 = p_to % 8 then
    v_ok := v_target = '.' and (p_to = p_from + v_ahead
      or (p_to = p_from + 2 * v_ahead and p_from / 8 = (case when v_white then 1 else 6 end)
          and substr(b, p_from + v_ahead + 1, 1) = '.'));
  elsif v_piece in ('P', 'p') then
    v_ok := (v_target <> '.' or p_to is not distinct from p_ep) and chess_attacks(b, p_from, p_to);
  elsif v_piece in ('K', 'k') and p_from = (case when v_white then 4 else 60 end) and abs(p_to - p_from) = 2 then
    v_ok := strpos(p_castling, case when p_to > p_from then (case when v_white then 'K' else 'k' end)
                                    else (case when v_white then 'Q' else 'q' end) end) > 0
      and (case when p_to > p_from then substr(b, p_from + 2, 2) = '..' else substr(b, p_from - 2, 3) = '...' end)
      and not chess_attacked(b, p_from, not v_white)
      and not chess_attacked(b, (p_from + p_to) / 2, not v_white);
  else
    v_ok := chess_attacks(b, p_from, p_to);
  end if;
  return v_ok and not chess_in_check(chess_apply(b, p_from, p_to, 'q'), v_white);
end $$;

-- Neither side has enough left to checkmate: bare kings, one knight or bishop,
-- or only bishops that all stand on the same colour.
create or replace function chess_too_few(b text)
returns bool language sql immutable set search_path = public as $$
  select count(*) filter (where p not in ('b')) = 0
         and count(distinct (i / 8 + i % 8) % 2) <= 1
      or count(*) = 1 and bool_and(p = 'n')
    from (select i, lower(substr(b, i + 1, 1)) p from generate_series(0, 63) i) s
   where p not in ('.', 'k');
$$;

-- ─── Clocks ──────────────────────────────────────────────────────────────────
-- When a turn ends for a player with p_ms left. The first 0.3 seconds of each turn
-- of a whole-game clock are free, to make up for the time a move takes to arrive.
create or replace function chess_turn_ends(p_ch challenges, p_ms numeric)
returns timestamptz language sql stable set search_path = public as $$
  select now() + make_interval(secs => coalesce(p_ch.move_seconds, (p_ms / 1000 + 0.3)::float8));
$$;

-- The first turn a side may offer a draw: once both have moved, then five moves
-- each after its last offer, so nobody is pestered.
create or replace function chess_next_offer(p_last int)
returns int language sql immutable set search_path = public as $$ select coalesce(p_last + 10, 3) $$;

-- A per-move clock allows one more second, so a move made in time is not lost to a
-- slow connection. A whole-game clock has its free time instead.
create or replace function chess_out_of_time(p_ch challenges)
returns bool language sql stable set search_path = public as $$
  select now() > p_ch.turn_deadline_at + make_interval(secs => case when p_ch.clock_seconds is null then 1 else 0 end);
$$;

create or replace function play_chess(p_code text, p_from int, p_to int, p_promotion text default 'q')
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_ch challenges; v_g chess_matches;
  v_white bool; v_piece text; v_b text; v_castling text; v_ep int; v_quiet int; v_seen text[];
  v_enemy text; v_key text; v_end text; v_ms numeric;
begin
  select * into v_ch from challenges where code = upper(p_code) for update;
  if not found or v_uid is null or v_ch.game_type <> 'CHESS'
     or v_uid not in (v_ch.creator_id, coalesce(v_ch.opponent_id, v_ch.creator_id)) then
    raise exception 'CHALLENGE_NOT_FOUND';
  end if;
  if v_ch.phase is distinct from 'IN_PROGRESS' or v_ch.settled then raise exception 'MATCH_NOT_ACTIVE'; end if;
  if v_ch.current_turn_id is distinct from v_uid then raise exception 'NOT_YOUR_TURN'; end if;
  if chess_out_of_time(v_ch) then raise exception 'OUT_OF_TIME'; end if;
  if p_from is null or p_to is null or p_from not between 0 and 63 or p_to not between 0 and 63
     or coalesce(p_promotion, '') not in ('q', 'r', 'b', 'n') then
    raise exception 'INVALID_MOVE';
  end if;

  select * into v_g from chess_matches where challenge_code = v_ch.code for update;
  v_white := v_uid = v_ch.first_player_id;
  v_piece := substr(v_g.board, p_from + 1, 1);
  if strpos(case when v_white then 'PNBRQK' else 'pnbrqk' end, v_piece) = 0
     or not chess_legal(v_g.board, v_g.castling, v_g.ep, p_from, p_to) then
    raise exception 'INVALID_MOVE';
  end if;

  v_b := chess_apply(v_g.board, p_from, p_to, p_promotion);

  -- Castling is lost once the king or that rook has moved, or the rook is taken.
  v_castling := v_g.castling;
  if p_from = 4  then v_castling := translate(v_castling, 'KQ', ''); end if;
  if p_from = 60 then v_castling := translate(v_castling, 'kq', ''); end if;
  if 7  in (p_from, p_to) then v_castling := replace(v_castling, 'K', ''); end if;
  if 0  in (p_from, p_to) then v_castling := replace(v_castling, 'Q', ''); end if;
  if 63 in (p_from, p_to) then v_castling := replace(v_castling, 'k', ''); end if;
  if 56 in (p_from, p_to) then v_castling := replace(v_castling, 'q', ''); end if;

  -- Only remembered when the other side can really capture in passing.
  if v_piece in ('P', 'p') and abs(p_to - p_from) = 16 then
    v_enemy := case when v_white then 'p' else 'P' end;
    v_ep := (p_from + p_to) / 2;
    if not exists (select 1 from unnest(array[p_to - 1, p_to + 1]) s
                    where substr(v_b, s + 1, 1) = v_enemy and chess_legal(v_b, v_castling, v_ep, s, v_ep)) then
      v_ep := null;
    end if;
  end if;

  v_quiet := case when v_piece in ('P', 'p') or substr(v_g.board, p_to + 1, 1) <> '.' then 0 else v_g.quiet + 1 end;
  v_key := concat_ws(' ', v_b, v_white::text, v_castling, v_ep);
  v_seen := case when v_quiet = 0 then array[v_key] else v_g.seen || v_key end;

  if not exists (select 1 from generate_series(0, 63) f, generate_series(0, 63) t
                  where strpos(case when v_white then 'pnbrqk' else 'PNBRQK' end, substr(v_b, f + 1, 1)) > 0
                    and chess_legal(v_b, v_castling, v_ep, f, t)) then
    v_end := case when chess_in_check(v_b, not v_white) then 'CHECKMATE' else 'STALEMATE' end;
  elsif chess_too_few(v_b) then v_end := 'TOO_FEW_PIECES';
  elsif cardinality(array_positions(v_seen, v_key)) >= 3 then v_end := 'REPETITION';
  elsif v_quiet >= 100 then v_end := 'FIFTY_MOVES';
  end if;

  if v_ch.clock_seconds is not null then
    v_ms := least(case when v_white then v_g.white_ms else v_g.black_ms end,
                  extract(epoch from v_ch.turn_deadline_at - now()) * 1000) + v_ch.increment_seconds * 1000;
  end if;

  insert into chess_moves(challenge_code, move_index, actor_id, from_sq, to_sq, promotion)
    values (v_ch.code, v_ch.turn_number - 1, v_uid, p_from, p_to,
      case when v_piece in ('P', 'p') and p_to / 8 in (0, 7) then p_promotion end);
  update chess_matches set board = v_b, castling = v_castling, ep = v_ep, quiet = v_quiet, seen = v_seen,
    white_ms = case when v_white then v_ms else white_ms end,
    black_ms = case when v_white then black_ms else v_ms end,
    draw_offered_by = case when draw_offered_by = v_uid then v_uid end,  -- moving turns down the other side's offer
    ended_by = v_end, ended_at = case when v_end is not null then now() end
   where challenge_code = v_ch.code;

  if v_end = 'CHECKMATE' then
    perform settle_challenge(v_ch.code, v_uid, 'WIN');
  elsif v_end is not null then
    perform settle_challenge(v_ch.code, null, 'DRAW');
  else
    update challenges set turn_number = turn_number + 1,
      turn_deadline_at = chess_turn_ends(v_ch, case when v_white then v_g.black_ms else v_g.white_ms end),
      current_turn_id = case when v_uid = creator_id then opponent_id else creator_id end
     where code = v_ch.code;
  end if;
end $$;

create or replace function resign_chess(p_code text)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_ch challenges;
begin
  select * into v_ch from challenges where code = upper(p_code) for update;
  if not found or v_uid is null or v_ch.game_type <> 'CHESS'
     or v_uid not in (v_ch.creator_id, coalesce(v_ch.opponent_id, v_ch.creator_id)) then
    raise exception 'CHALLENGE_NOT_FOUND';
  end if;
  if v_ch.phase is distinct from 'IN_PROGRESS' or v_ch.settled then raise exception 'MATCH_NOT_ACTIVE'; end if;
  update chess_matches set ended_by = 'RESIGNED', ended_at = now() where challenge_code = v_ch.code;
  perform settle_challenge(v_ch.code,
    case when v_uid = v_ch.creator_id then v_ch.opponent_id else v_ch.creator_id end, 'WIN');
end $$;

-- Offers a draw, or agrees to the one the other player has offered.
create or replace function offer_draw(p_code text)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_ch challenges; v_g chess_matches; v_white bool;
begin
  select * into v_ch from challenges where code = upper(p_code) for update;
  if not found or v_uid is null or v_ch.game_type <> 'CHESS'
     or v_uid not in (v_ch.creator_id, coalesce(v_ch.opponent_id, v_ch.creator_id)) then
    raise exception 'CHALLENGE_NOT_FOUND';
  end if;
  if v_ch.phase is distinct from 'IN_PROGRESS' or v_ch.settled then raise exception 'MATCH_NOT_ACTIVE'; end if;
  if chess_out_of_time(v_ch) then raise exception 'OUT_OF_TIME'; end if;

  select * into v_g from chess_matches where challenge_code = v_ch.code for update;
  if v_g.draw_offered_by = v_uid then return; end if;
  if v_g.draw_offered_by is not null then
    update chess_matches set ended_by = 'AGREED', ended_at = now() where challenge_code = v_ch.code;
    perform settle_challenge(v_ch.code, null, 'DRAW');
    return;
  end if;

  v_white := v_uid = v_ch.first_player_id;
  if v_ch.turn_number < chess_next_offer(case when v_white then v_g.white_offer_at else v_g.black_offer_at end) then
    raise exception 'DRAW_OFFER_WAIT';
  end if;
  update chess_matches set draw_offered_by = v_uid,
    white_offer_at = case when v_white then v_ch.turn_number else white_offer_at end,
    black_offer_at = case when v_white then black_offer_at else v_ch.turn_number end
   where challenge_code = v_ch.code;
end $$;

-- Turns down the other player's offer. Does nothing if there is none.
create or replace function decline_draw(p_code text)
returns void language sql security definer set search_path = public as $$
  update chess_matches g set draw_offered_by = null from challenges c
   where c.code = upper(p_code) and g.challenge_code = c.code and not c.settled
     and auth.uid() in (c.creator_id, c.opponent_id) and g.draw_offered_by <> auth.uid();
$$;

-- ─── Shared match functions, updated from 0009 ───────────────────────────────
create or replace function settle_challenge(p_code text, p_winner uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare v_ch challenges; v_pot bigint; v_fee bigint := 0; v_dev bigint := 0; v_win bigint := 0;
  v_each bigint := 0;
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
  elsif p_reason = 'DRAW' and v_ch.draw_fee then
    -- Each player gets their own stake back minus the fee, rounded in their favour.
    v_each := v_ch.stake - (v_ch.stake * (v_ch.fee_dev_pct + v_ch.fee_protocol_pct)) / 100;
    v_fee := v_pot - 2 * v_each;
    v_dev := (v_fee * v_ch.fee_dev_pct) / (v_ch.fee_dev_pct + v_ch.fee_protocol_pct);
    perform wallet_apply(v_ch.creator_id,  v_each, 'DRAW_RETURN', p_code);
    perform wallet_apply(v_ch.opponent_id, v_each, 'DRAW_RETURN', p_code);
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
    phase = case when mode = 'SYNC' then 'COMPLETE' else phase end,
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
      'pot', v_pot, 'winnerAmount', v_win, 'drawAmount', nullif(v_each, 0), 'developerAmount', v_dev,
      'protocolAmount', v_fee - v_dev, 'winnerUid', p_winner, 'reason', p_reason,
      'finalizedAt', (extract(epoch from now()) * 1000)::bigint)
   where code = p_code;
end $$;

drop function if exists create_challenge(game_type, bigint, text);
drop function if exists create_challenge(game_type, bigint, text, int);
create or replace function create_challenge(p_game game_type, p_stake bigint, p_rematch_of text default null,
  p_move_seconds int default null, p_clock_seconds int default null, p_increment_seconds int default 0)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_uid    uuid := auth.uid();
  v_live   bool := p_game in ('CONNECT4', 'CHESS');
  v_code   text := upper(substr(md5(gen_random_uuid()::text), 1, 8));
  v_old    challenges;
  v_target uuid;
  v_first  uuid;
  v_grid   int[];
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_stake is null or p_stake < 1 then raise exception 'INVALID_STAKE'; end if;
  if p_game = 'CHESS' and not coalesce(case when p_clock_seconds is null then p_move_seconds in (5, 10, 30)
       else p_move_seconds is null and (p_clock_seconds, p_increment_seconds) in
         ((60,0), (180,0), (300,0), (600,0), (900,0), (1800,0), (180,2), (300,3)) end, false) then
    raise exception 'INVALID_SPEED';
  end if;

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
      rules, rematch_of, first_player_id, move_seconds,
      clock_seconds, increment_seconds, draw_fee)
    values (v_code, p_game, '', p_stake, 'AWAITING_OPPONENT', v_uid, v_target, p_stake,
      now() + case when v_live then interval '30 minutes' else interval '24 hours' end,
      case when v_live then 'SYNC' else 'ASYNC' end,
      case when v_live then 'WAITING_READY' end, false, false, 0,
      2, v_old.code, v_first, case when p_game = 'CHESS' then p_move_seconds end,
      case when p_game = 'CHESS' then p_clock_seconds end,
      case when p_game = 'CHESS' and p_clock_seconds is not null then p_increment_seconds else 0 end,
      p_game = 'CHESS');

  if p_game = 'CHESS' then
    insert into chess_matches(challenge_code, white_ms, black_ms)
      values (v_code, p_clock_seconds * 1000, p_clock_seconds * 1000);
  elsif p_game = 'CONNECT4' then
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

create or replace function get_invite(p_code text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'code', c.code, 'gameType', c.game_type, 'stake', c.stake, 'moveSeconds', c.move_seconds,
    'clockSeconds', c.clock_seconds, 'incrementSeconds', c.increment_seconds,
    'creatorName', coalesce(p.display_name, 'A friend'),
    'secondsLeft', greatest(0, extract(epoch from c.expires_at - now())),
    'state', case
      when auth.uid() in (c.creator_id, c.opponent_id) then 'YOURS'
      when c.target_opponent_id is not null and c.target_opponent_id is distinct from auth.uid()
           and auth.uid() is not null then 'TAKEN'
      when c.settled and c.opponent_id is null then 'CLOSED'
      when c.status <> 'AWAITING_OPPONENT' then 'TAKEN'
      when now() > c.expires_at then 'CLOSED'
      when c.mode = 'ASYNC' and not c.creator_done then 'NOT_READY'
      else 'OPEN' end)
  from challenges c left join profiles p on p.id = c.creator_id
  where c.code = upper(p_code) and c.rules = 2;
$$;

create or replace function accept_challenge(p_code text)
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
  if v_ch.mode = 'ASYNC' and not v_ch.creator_done then raise exception 'CREATOR_NOT_FINISHED'; end if;

  perform wallet_apply(v_uid, -v_ch.stake, 'CHALLENGE_FUND', v_ch.code);

  if v_ch.mode = 'SYNC' then
    update challenges set opponent_id = v_uid, escrowed_opponent = stake, status = 'FULLY_FUNDED',
      ready_deadline_at = now() + interval '3 minutes'
     where code = v_ch.code;
  else
    update challenges set opponent_id = v_uid, escrowed_opponent = stake, status = 'MATCH_ACTIVE',
      match_deadline_at = now() + interval '24 hours'
     where code = v_ch.code;
  end if;
end $$;

create or replace function start_run(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_ch challenges; v_b challenge_boards; v_at timestamptz;
begin
  select * into v_ch from challenges where code = upper(p_code) for update;
  if not found or v_uid is null or v_ch.rules <> 2 or v_ch.mode <> 'ASYNC'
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

create or replace function finish_run(p_code text, p_taps int[], p_client_ms numeric)
returns numeric language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_ch challenges; v_b challenge_boards; v_at timestamptz;
  v_server numeric; v_ms numeric; v_want int[]; v_a numeric;
begin
  select * into v_ch from challenges where code = upper(p_code) for update;
  if not found or v_uid is null or v_ch.rules <> 2 or v_ch.mode <> 'ASYNC'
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

create or replace function set_ready(p_code text)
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
      turn_deadline_at = interval '4 seconds' +   -- the coin toss screen
        case when v_ch.game_type = 'CHESS' then chess_turn_ends(v_ch, v_ch.clock_seconds * 1000)
             else now() + interval '30 seconds' end
     where code = v_ch.code;
    update chess_matches set started_at = now() where challenge_code = v_ch.code;
    update connect4_matches set phase = 'IN_PROGRESS', started_at = now() where challenge_code = v_ch.code;
  end if;
end $$;

create or replace function adjudicate(p_code text)
returns void language plpgsql security definer set search_path = public as $$
declare v_ch challenges;
begin
  select * into v_ch from challenges where code = upper(p_code) for update;
  if not found or v_ch.settled then return; end if;

  if v_ch.status = 'AWAITING_OPPONENT' and now() > v_ch.expires_at then
    perform settle_challenge(v_ch.code, null, 'REFUND');
  elsif v_ch.status = 'FULLY_FUNDED' and now() > v_ch.ready_deadline_at then
    perform settle_challenge(v_ch.code, null, 'NO_SHOW_REFUND');
  elsif v_ch.status = 'MATCH_ACTIVE' and v_ch.mode = 'ASYNC' and now() > v_ch.match_deadline_at then
    perform settle_challenge(v_ch.code, v_ch.creator_id, 'FORFEIT');  -- the creator has always played
  elsif v_ch.phase = 'IN_PROGRESS' and (case when v_ch.game_type = 'CHESS' then chess_out_of_time(v_ch)
                                             else now() > v_ch.turn_deadline_at end) then
    perform settle_challenge(v_ch.code,
      case when v_ch.current_turn_id = v_ch.creator_id then v_ch.opponent_id else v_ch.creator_id end, 'FORFEIT');
  end if;
end $$;

create or replace function match_view(p_code text)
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
    'moveSeconds', v_ch.move_seconds,
    'clockSeconds', v_ch.clock_seconds, 'incrementSeconds', v_ch.increment_seconds,
    'chess', (select jsonb_build_object('board', g.board, 'castling', g.castling, 'ep', g.ep,
                'iAmWhite', v_ch.first_player_id = v_uid, 'endedBy', g.ended_by,
                'whiteMs', g.white_ms, 'blackMs', g.black_ms,
                'drawOffer', case when g.draw_offered_by = v_uid then 'mine'
                                  when g.draw_offered_by is not null then 'theirs' end,
                'canOfferDraw', g.draw_offered_by is null and v_ch.turn_number >= chess_next_offer(
                  case when v_ch.first_player_id = v_uid then g.white_offer_at else g.black_offer_at end),
                'last', (select jsonb_build_array(m.from_sq, m.to_sq) from chess_moves m
                          where m.challenge_code = v_ch.code order by m.move_index desc limit 1))
              from chess_matches g where g.challenge_code = v_ch.code),
    'settled', v_ch.settled, 'result', v_ch.result_type,
    'won', v_ch.winner_id is not null and v_ch.winner_id = v_uid,
    'payout', v_ch.settlement_snapshot,
    'rematch', (select jsonb_build_object('code', r.code, 'mine', r.creator_id = v_uid,
                  'open', r.mode = 'SYNC' or r.creator_done, 'stake', r.stake)
                from challenges r where r.rematch_of = v_ch.code and not r.settled limit 1));
end $$;

create or replace function my_matches()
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
          and (c.mode = 'SYNC' or c.creator_done)))
  ) t;
$$;

-- ─── Who may call what ───────────────────────────────────────────────────────
-- Replaced functions keep their permissions from 0009. New ones start closed.
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and (p.proname like 'chess\_%' or p.proname in ('play_chess', 'resign_chess', 'offer_draw', 'decline_draw', 'create_challenge'))
  loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
  end loop;
end $$;
grant execute on function
  play_chess(text, int, int, text), resign_chess(text), offer_draw(text), decline_draw(text),
  create_challenge(game_type, bigint, text, int, int, int)
  to authenticated;

commit;
