-- ============================================================================
-- Play4Stakes — 0015_made_you_look.sql   (run after 0014)
-- Paste the whole file into Supabase → SQL Editor → New query → Run.
-- Safe to re-run. It either applies completely or changes nothing, and it stops
-- with a plain message if 0011, 0013 or 0014 still needs to be run.
-- Run it BEFORE the matching site update goes live. The older site keeps
-- working after it, and matches in progress are not touched.
-- If you ever run 0009, 0011, 0013 or 0014 again, run the later files again
-- straight after it, in order, ending with this one.
--
-- What it does
--   • Adds Made You Look: a live match of one round, best of 3 or best of 5.
--   • One player points while the other looks, both in secret. Pointing where the
--     other player looks is a catch. Each player points once in every round.
--   • One catch between them wins the round. Two, or none, replays it.
--   • Not picking in time loses the round. If neither player picks for two turns
--     in a row, both stakes go back in full.
-- ============================================================================
begin;

-- Looks inside the shared functions, because running an older file again puts
-- its older versions back.
do $$
begin
  if not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace
                  and proname = 'settle_challenge' and strpos(prosrc, 'draw_fee') > 0)
     or not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace
                  and proname = 'finish_run' and strpos(prosrc, 'check_run') > 0)
     or not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace
                  and proname = 'match_view' and strpos(prosrc, 'rps_matches') > 0) then
    raise exception 'Run 0011_chess.sql, then 0013_math_games_and_sudoku_levels.sql, then 0014_rock_paper_scissors.sql, then this file again. Nothing was changed.';
  end if;
end $$;

-- A new enum value cannot be used until this commits, so SQL functions below
-- never name it directly.
alter type game_type add value if not exists 'LOOK';

-- The turn being played. challenges.turn_number counts every turn in the match,
-- and challenges.first_player_id points first in every round.
create table if not exists look_matches (
  challenge_code text primary key references challenges(code) on delete cascade,
  creator_pick   text check (creator_pick  in ('UP', 'DOWN', 'LEFT', 'RIGHT')),
  opponent_pick  text check (opponent_pick in ('UP', 'DOWN', 'LEFT', 'RIGHT')),
  round_number   int  not null default 1,      -- counting rounds that are replayed
  second_turn    bool not null default false,  -- the other player is pointing now
  first_caught   bool not null default false,  -- the first player got a catch this round
  creator_score  int  not null default 0,
  opponent_score int  not null default 0,
  idle_turns     int  not null default 0       -- turns in a row that nobody picked in
);
-- Turns that are over. A missing pick means that player ran out of time.
create table if not exists look_turns (
  challenge_code text not null references challenges(code) on delete cascade,
  turn_number    int  not null,
  round_number   int  not null,
  pointer_id     uuid not null,
  creator_pick   text,
  opponent_pick  text,
  caught         bool not null,
  round_over     bool not null,
  winner_id      uuid,                         -- who won the round, if this turn decided it
  ended_at       timestamptz not null default now(),
  primary key (challenge_code, turn_number)
);
-- No player can read these tables, and they are not in live updates. Players
-- see them through match_view only, which leaves out a friend's unrevealed pick.
alter table look_matches enable row level security;
alter table look_turns   enable row level security;
revoke all on look_matches, look_turns from public, anon, authenticated;

-- ─── Turns ───────────────────────────────────────────────────────────────────
-- The clock is the one in Rock Paper Scissors: rps_round_ends and rps_out_of_time.

-- Scores the turn, then ends the match or starts the next turn.
-- Only called once both picks are in, or time is up.
create or replace function look_finish_turn(p_code text)
returns void language plpgsql security definer set search_path = public as $$
declare v_ch challenges; v_g look_matches; v_second uuid; v_caught bool; v_missed bool; v_over bool; v_winner uuid;
begin
  select * into v_ch from challenges where code = p_code for update;
  select * into v_g from look_matches where challenge_code = p_code for update;

  v_second := case when v_ch.first_player_id = v_ch.creator_id then v_ch.opponent_id else v_ch.creator_id end;
  v_caught := coalesce(v_g.creator_pick = v_g.opponent_pick, false);
  v_missed := (v_g.creator_pick is null) <> (v_g.opponent_pick is null);   -- just one of them
  v_over   := v_missed or v_g.second_turn;
  v_winner := case
    when v_missed then case when v_g.opponent_pick is null then v_ch.creator_id else v_ch.opponent_id end
    when not v_over or v_caught = v_g.first_caught then null
    when v_caught then v_second
    else v_ch.first_player_id end;

  insert into look_turns(challenge_code, turn_number, round_number, pointer_id, creator_pick, opponent_pick, caught, round_over, winner_id)
    values (p_code, v_ch.turn_number, v_g.round_number,
      case when v_g.second_turn then v_second else v_ch.first_player_id end,
      v_g.creator_pick, v_g.opponent_pick, v_caught, v_over, v_winner);
  update look_matches set creator_pick = null, opponent_pick = null,
    round_number   = round_number + v_over::int,
    second_turn    = not v_over,
    first_caught   = not v_over and v_caught,
    creator_score  = creator_score  + (v_winner is not distinct from v_ch.creator_id)::int,
    opponent_score = opponent_score + (v_winner is not distinct from v_ch.opponent_id)::int,
    idle_turns = case when coalesce(v_g.creator_pick, v_g.opponent_pick) is null then idle_turns + 1 else 0 end
   where challenge_code = p_code returning * into v_g;

  if greatest(v_g.creator_score, v_g.opponent_score) >= v_ch.wins_needed then
    perform settle_challenge(p_code, v_winner, case when v_missed then 'FORFEIT' else 'WIN' end);
  elsif v_g.idle_turns >= 2 then
    perform settle_challenge(p_code, null, 'DRAW');   -- both have left; no fee
  else
    update challenges set turn_number = turn_number + 1, turn_deadline_at = rps_round_ends() where code = p_code;
  end if;
end $$;

-- Locks in a direction, to point or to look. It cannot be changed. p_turn stops
-- a late tap from counting for the next turn.
create or replace function play_look(p_code text, p_turn int, p_pick text)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_ch challenges; v_g look_matches;
begin
  select * into v_ch from challenges where code = upper(p_code) for update;
  if not found or v_uid is null or v_ch.game_type <> 'LOOK'
     or v_uid not in (v_ch.creator_id, coalesce(v_ch.opponent_id, v_ch.creator_id)) then
    raise exception 'CHALLENGE_NOT_FOUND';
  end if;
  if v_ch.phase is distinct from 'IN_PROGRESS' or v_ch.settled then raise exception 'MATCH_NOT_ACTIVE'; end if;
  if p_turn is distinct from v_ch.turn_number then raise exception 'TURN_OVER'; end if;
  if rps_out_of_time(v_ch) then raise exception 'OUT_OF_TIME'; end if;
  if p_pick is null or p_pick not in ('UP', 'DOWN', 'LEFT', 'RIGHT') then raise exception 'INVALID_MOVE'; end if;

  select * into v_g from look_matches where challenge_code = v_ch.code for update;
  if (case when v_uid = v_ch.creator_id then v_g.creator_pick else v_g.opponent_pick end) is not null then
    raise exception 'ALREADY_PICKED';
  end if;
  update look_matches set
    creator_pick  = case when v_uid = v_ch.creator_id then p_pick else creator_pick end,
    opponent_pick = case when v_uid = v_ch.creator_id then opponent_pick else p_pick end
   where challenge_code = v_ch.code returning * into v_g;
  if v_g.creator_pick is not null and v_g.opponent_pick is not null then
    perform look_finish_turn(v_ch.code);
  end if;
end $$;

-- ─── Shared match functions, updated from 0014 ──────────────────────
-- Older versions of create_challenge take fewer choices. Only one may exist.
do $$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc
            where pronamespace = 'public'::regnamespace and proname = 'create_challenge' loop
    execute 'drop function ' || f;
  end loop;
end $$;
create or replace function create_challenge(p_game game_type, p_stake bigint, p_rematch_of text default null,
  p_move_seconds int default null, p_clock_seconds int default null, p_increment_seconds int default 0,
  p_board_size int default null, p_level text default 'MEDIUM', p_wins int default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_uid    uuid := auth.uid();
  v_live   bool := p_game in ('CONNECT4', 'CHESS', 'RPS', 'LOOK');
  v_code   text := upper(substr(md5(gen_random_uuid()::text), 1, 8));
  v_old    challenges;
  v_target uuid;
  v_first  uuid;
  v_board  jsonb;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_stake is null or p_stake < 1 then raise exception 'INVALID_STAKE'; end if;
  if p_game = 'CHESS' and not coalesce(case when p_clock_seconds is null then p_move_seconds in (5, 10, 30)
       else p_move_seconds is null and (p_clock_seconds, p_increment_seconds) in
         ((60,0), (180,0), (300,0), (600,0), (900,0), (1800,0), (180,2), (300,3)) end, false) then
    raise exception 'INVALID_SPEED';
  end if;
  if p_game in ('SLIDER', 'SLIDER_SHUFFLE') and not coalesce(p_board_size in (3, 4, 6), false) then
    raise exception 'INVALID_SIZE';
  end if;
  if p_game = 'SUDOKU' and not coalesce(p_level in ('EASY', 'MEDIUM', 'HARD'), false) then
    raise exception 'INVALID_LEVEL';
  end if;
  if p_game in ('RPS', 'LOOK') and not coalesce(p_wins between 1 and 3, false) then
    raise exception 'INVALID_LENGTH';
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
      clock_seconds, increment_seconds, draw_fee, board_size, level, wins_needed)
    values (v_code, p_game, '', p_stake, 'AWAITING_OPPONENT', v_uid, v_target, p_stake,
      now() + case when v_live then interval '30 minutes' else interval '24 hours' end,
      case when v_live then 'SYNC' else 'ASYNC' end,
      case when v_live then 'WAITING_READY' end, false, false, 0,
      2, v_old.code, v_first, case when p_game = 'CHESS' then p_move_seconds end,
      case when p_game = 'CHESS' then p_clock_seconds end,
      case when p_game = 'CHESS' and p_clock_seconds is not null then p_increment_seconds else 0 end,
      p_game = 'CHESS', case when p_game in ('SLIDER', 'SLIDER_SHUFFLE') then p_board_size end,
      case when p_game = 'SUDOKU' then p_level end,
      case when p_game in ('RPS', 'LOOK') then p_wins end);

  if p_game = 'CHESS' then
    insert into chess_matches(challenge_code, white_ms, black_ms)
      values (v_code, p_clock_seconds * 1000, p_clock_seconds * 1000);
  elsif p_game = 'CONNECT4' then
    insert into connect4_matches(challenge_code, board_state, phase)
      values (v_code, array_fill(0, array[42])::smallint[], 'WAITING_READY');
  elsif p_game = 'RPS' then
    insert into rps_matches(challenge_code) values (v_code);
  elsif p_game = 'LOOK' then
    insert into look_matches(challenge_code) values (v_code);
  else
    -- Made once here, so both players are always given the same one.
    v_board := run_board(p_game, p_board_size, p_level);
    insert into challenge_boards(challenge_code, grid, targets)
      select v_code, b.grid, b.targets from jsonb_to_record(v_board) b(grid int[], targets int[]);
  end if;
  return v_code;
end $$;

create or replace function get_invite(p_code text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'code', c.code, 'gameType', c.game_type, 'stake', c.stake, 'moveSeconds', c.move_seconds,
    'clockSeconds', c.clock_seconds, 'incrementSeconds', c.increment_seconds,
    'boardSize', c.board_size, 'level', c.level, 'winsNeeded', c.wins_needed,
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

  if v_ch.ready_creator and v_ch.ready_opponent and v_ch.game_type = 'RPS' then
    -- Both pick at once, so there is no coin toss and nobody's turn.
    update challenges set status = 'MATCH_ACTIVE', phase = 'IN_PROGRESS', turn_number = 1,
      turn_deadline_at = rps_round_ends()
     where code = v_ch.code;
  elsif v_ch.ready_creator and v_ch.ready_opponent and v_ch.game_type = 'LOOK' then
    -- Both pick at once, so it is nobody's turn. The first player is the one who points first.
    update challenges set status = 'MATCH_ACTIVE', phase = 'IN_PROGRESS', turn_number = 1,
      first_player_id = coalesce(first_player_id, case when random() < 0.5 then creator_id else opponent_id end),
      turn_deadline_at = rps_round_ends()
     where code = v_ch.code;
  elsif v_ch.ready_creator and v_ch.ready_opponent then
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
  elsif v_ch.phase = 'IN_PROGRESS' and v_ch.game_type = 'RPS' then
    if rps_out_of_time(v_ch) then perform rps_finish_round(v_ch.code); end if;
  elsif v_ch.phase = 'IN_PROGRESS' and v_ch.game_type = 'LOOK' then
    if rps_out_of_time(v_ch) then perform look_finish_turn(v_ch.code); end if;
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
    'myMistakes', (select mistakes from async_results where challenge_code = v_ch.code and player_id = v_uid),
    'friendMistakes', case when v_ch.settled then
      (select mistakes from async_results where challenge_code = v_ch.code and player_id = v_other) end,
    'boardSize', v_ch.board_size, 'level', v_ch.level, 'winsNeeded', v_ch.wins_needed,
    -- Shown before Start. The starting board stays secret until the clock runs.
    'target', case when v_ch.board_size is not null then
      (select to_jsonb(targets) from challenge_boards where challenge_code = v_ch.code) end,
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
    -- The friend's pick for the round being played is never sent, only whether it is in.
    'rps', (select jsonb_build_object(
                'myScore', case when v_me_creator then g.creator_score else g.opponent_score end,
                'friendScore', case when v_me_creator then g.opponent_score else g.creator_score end,
                'myPick', case when v_me_creator then g.creator_pick else g.opponent_pick end,
                'friendPicked', (case when v_me_creator then g.opponent_pick else g.creator_pick end) is not null,
                'rounds', (select coalesce(jsonb_agg(jsonb_build_object(
                    'mine', case when v_me_creator then r.creator_pick else r.opponent_pick end,
                    'theirs', case when v_me_creator then r.opponent_pick else r.creator_pick end,
                    'won', r.winner_id = v_uid) order by r.round_number), '[]'::jsonb)
                  from rps_rounds r where r.challenge_code = v_ch.code))
              from rps_matches g where g.challenge_code = v_ch.code),
    'look', (select jsonb_build_object(
                'myScore', case when v_me_creator then g.creator_score else g.opponent_score end,
                'friendScore', case when v_me_creator then g.opponent_score else g.creator_score end,
                'myPick', case when v_me_creator then g.creator_pick else g.opponent_pick end,
                'friendPicked', (case when v_me_creator then g.opponent_pick else g.creator_pick end) is not null,
                'iPoint', (v_ch.first_player_id = v_uid) <> g.second_turn,
                'round', g.round_number,
                'turns', (select coalesce(jsonb_agg(jsonb_build_object(
                    'round', t.round_number, 'iPointed', t.pointer_id = v_uid,
                    'mine', case when v_me_creator then t.creator_pick else t.opponent_pick end,
                    'theirs', case when v_me_creator then t.opponent_pick else t.creator_pick end,
                    'caught', t.caught, 'roundOver', t.round_over,
                    'won', t.winner_id = v_uid) order by t.turn_number), '[]'::jsonb)
                  from look_turns t where t.challenge_code = v_ch.code))
              from look_matches g where g.challenge_code = v_ch.code),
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
      'code', c.code, 'gameType', c.game_type, 'boardSize', c.board_size, 'level', c.level, 'winsNeeded', c.wins_needed, 'stake', c.stake, 'status', c.status,
      'createdAt', c.created_at,
      'isCreator', c.creator_id = auth.uid(),
      'invited', c.opponent_id is null and c.target_opponent_id = auth.uid(),
      'friendName', (select display_name from profiles where id =
         case when c.creator_id = auth.uid() then coalesce(c.opponent_id, c.target_opponent_id) else c.creator_id end),
      'myDone', case when c.creator_id = auth.uid() then c.creator_done else c.opponent_done end,
      'myReady', case when c.creator_id = auth.uid() then c.ready_creator else c.ready_opponent end,
      'myTurn', c.phase = 'IN_PROGRESS' and (c.current_turn_id = auth.uid() or exists (
         select 1 from rps_matches g where g.challenge_code = c.code
            and (case when c.creator_id = auth.uid() then g.creator_pick else g.opponent_pick end) is null)
         or exists (
         select 1 from look_matches g where g.challenge_code = c.code
            and (case when c.creator_id = auth.uid() then g.creator_pick else g.opponent_pick end) is null)),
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
-- Replaced functions keep their permissions. New ones start closed.
revoke all on function look_finish_turn(text), play_look(text, int, text),
  create_challenge(game_type, bigint, text, int, int, int, int, text, int)
  from public, anon, authenticated;
grant execute on function play_look(text, int, text),
  create_challenge(game_type, bigint, text, int, int, int, int, text, int) to authenticated;

commit;
