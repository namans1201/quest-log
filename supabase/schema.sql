-- QuestLog database for Supabase. Run this whole file once in the Supabase SQL Editor (safe to re-run).
-- Afterwards make yourself the admin (use the Google address you sign in with):
--     select private.make_admin('you@example.com', 'Your name');
-- That also creates your own player. Everyone else is added from the app's admin page.
--
-- Security model: the browser never talks to these tables. RLS is on with no policies and all table
-- privileges are revoked, so the ONLY way in is the functions below. Each one works out who is calling
-- from the verified Google email in their login token, then checks it against ql_members.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ───────────── tables ─────────────

create table if not exists public.ql_players (
  id         text primary key check (id ~ '^[a-z0-9-]{1,32}$'),
  name       text not null check (char_length(name) between 1 and 14 and name = btrim(name) and name !~ '[[:cntrl:]]'),
  avatar     text not null check (avatar ~ '^[a-z]{1,16}$'),
  color      text not null check (color ~ '^#[0-9A-F]{6}$'),
  created_at timestamptz not null default now()
);

-- Who may sign in, and as which player. One player can have several emails.
create table if not exists public.ql_members (
  email      text primary key check (email = lower(btrim(email)) and email ~ '^[^@[:space:]]+@[^@[:space:]]+$' and char_length(email) <= 254),
  player_id  text references public.ql_players (id) on delete set null,
  is_admin   boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists ql_members_player on public.ql_members (player_id);

create table if not exists public.ql_records (
  player_id     text not null references public.ql_players (id) on delete cascade,
  game_id       text not null check (game_id ~ '^[a-z0-9-]{1,32}$'),
  day           date not null,                 -- the game's own puzzle day
  at            bigint not null check (at >= 0), -- ms epoch, last write wins
  score         text check (char_length(score) <= 32),
  score_kind    text check (score_kind in ('fraction', 'number', 'time', 'percent')),
  score_value   numeric,                       -- null with kind 'fraction' = failed (X/6)
  score_max     numeric,
  puzzle_number integer check (puzzle_number between 0 and 10000000),
  share_text    text check (char_length(share_text) <= 500),
  primary key (player_id, game_id, day)
);
create index if not exists ql_records_day on public.ql_records (day);

create table if not exists public.ql_favorites (
  player_id text primary key references public.ql_players (id) on delete cascade,
  game_ids  text[] not null check (cardinality(game_ids) <= 200)
);

-- One counter, bumped on every write, so an idle device can ask "anything new?" cheaply.
create table if not exists private.ql_meta (only_row boolean primary key default true check (only_row), rev bigint not null default 1);
insert into private.ql_meta default values on conflict do nothing;

alter table public.ql_players   enable row level security;
alter table public.ql_members   enable row level security;
alter table public.ql_records   enable row level security;
alter table public.ql_favorites enable row level security;
revoke all on public.ql_players, public.ql_members, public.ql_records, public.ql_favorites from public, anon, authenticated;

-- ───────────── internals ─────────────

create or replace function private.bump_rev() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update private.ql_meta set rev = rev + 1;
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['ql_players', 'ql_members', 'ql_records', 'ql_favorites'] loop
    execute format('drop trigger if exists ql_bump on public.%I', t);
    execute format('create trigger ql_bump after insert or update or delete on public.%I for each statement execute function private.bump_rev()', t);
  end loop;
end $$;

-- The caller's email, only if they came in through Google (so a password sign-up can't pose as someone).
create or replace function private.caller_email() returns text language sql stable set search_path = '' as $$
  select case
    when coalesce(auth.jwt() -> 'app_metadata' -> 'providers', '[]'::jsonb) ? 'google'
     and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
    then nullif(lower(btrim(auth.jwt() ->> 'email')), '')
  end
$$;

create or replace function private.caller() returns public.ql_members language sql stable security definer set search_path = '' as $$
  select m from public.ql_members m where m.email = private.caller_email()
$$;

create or replace function private.require_admin() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce((private.caller()).is_admin, false) then
    raise exception 'admin_only' using errcode = 'QL403';
  end if;
end $$;

-- Players may only write as themselves. The admin may write for anyone (needed to restore a backup).
create or replace function private.require_writer(p_player text) returns void language plpgsql stable security definer set search_path = '' as $$
declare c public.ql_members := private.caller();
begin
  if c.email is null then raise exception 'not_a_member' using errcode = 'QL401'; end if;
  if c.player_id is distinct from p_player and not c.is_admin then raise exception 'not_your_player' using errcode = 'QL403'; end if;
  if not exists (select 1 from public.ql_players where id = p_player) then raise exception 'player_not_found' using errcode = 'QL404'; end if;
end $$;

-- Run from the SQL Editor only. With a name it also creates the admin's own player (skipped if they have one).
create or replace function private.make_admin(p_email text, p_name text default null) returns text language plpgsql set search_path = '' as $$
declare v_email text := lower(btrim(p_email)); v_id text := 'p-' || substr(md5(lower(btrim(p_email))), 1, 12);
begin
  insert into public.ql_members (email, is_admin) values (v_email, true)
  on conflict (email) do update set is_admin = true;
  if p_name is not null and (select player_id from public.ql_members where email = v_email) is null then
    insert into public.ql_players (id, name, avatar, color) values (v_id, btrim(p_name), 'diver', '#2ED8B0') on conflict (id) do nothing;
    update public.ql_members set player_id = v_id where email = v_email;
  end if;
  return v_email || ' is now an admin';
end $$;

-- ───────────── reading ─────────────

create or replace function public.ql_state(p_rev bigint default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  c public.ql_members := private.caller();
  v_me jsonb;
  v_rev bigint;
begin
  if c.email is null then
    return jsonb_build_object('me', jsonb_build_object('email', private.caller_email(), 'member', false, 'isAdmin', false, 'playerId', null));
  end if;
  v_me := jsonb_build_object('email', c.email, 'member', c.is_admin or c.player_id is not null, 'isAdmin', c.is_admin, 'playerId', c.player_id);
  if not c.is_admin and c.player_id is null then return jsonb_build_object('me', v_me); end if;

  select rev into v_rev from private.ql_meta;
  if p_rev is not distinct from v_rev then return jsonb_build_object('me', v_me, 'rev', v_rev, 'unchanged', true); end if;

  return jsonb_build_object(
    'me', v_me,
    'rev', v_rev,
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'avatar', p.avatar, 'color', p.color) order by p.created_at, p.id) from public.ql_players p), '[]'::jsonb),
    'favorites', coalesce((select jsonb_object_agg(f.player_id, to_jsonb(f.game_ids)) from public.ql_favorites f), '{}'::jsonb),
    'records', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'playerId', r.player_id, 'gameId', r.game_id, 'day', r.day, 'at', r.at,
        'score', r.score, 'puzzleNumber', r.puzzle_number, 'shareText', r.share_text)))
      from public.ql_records r where r.day >= current_date - 45), '[]'::jsonb)
  ) || case when c.is_admin then jsonb_build_object(
    'members', coalesce((select jsonb_agg(jsonb_build_object('email', m.email, 'playerId', m.player_id, 'isAdmin', m.is_admin) order by m.created_at, m.email) from public.ql_members m), '[]'::jsonb)
  ) else '{}'::jsonb end;
end $$;

-- Called once a day by Vercel so a quiet free project isn't paused. Reveals nothing.
create or replace function public.ql_keepalive() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.ql_meta)
$$;

-- ───────────── leaderboard ─────────────

-- Points: 10 per game cleared, +20 on a day with 5 or more clears, +5 for each day that continues a streak.
-- Days are the games' own puzzle days. p_today is the viewer's local date; weeks start on Monday.
create or replace function public.ql_leaderboard(p_today date) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  c public.ql_members := private.caller();
  v_week date := date_trunc('week', p_today)::date;
  v jsonb;
begin
  if c.email is null or (c.player_id is null and not c.is_admin) then raise exception 'not_a_member' using errcode = 'QL401'; end if;
  if p_today is null or p_today not between current_date - 1 and current_date + 1 then raise exception 'day_out_of_range' using errcode = 'QL400'; end if;

  with days as (
    select r.player_id, r.day, count(*)::int as clears from public.ql_records r where r.day <= p_today group by 1, 2
  ), scored as (
    select d.*, d.clears * 10
      + case when d.clears >= 5 then 20 else 0 end
      + case when lag(d.day) over w = d.day - 1 then 5 else 0 end as points,
      d.day - (row_number() over w)::int as run
    from days d window w as (partition by d.player_id order by d.day)
  ), runs as (
    select player_id, count(*)::int as len, max(day) as last_day from scored group by player_id, run
  ), totals as (
    select player_id,
      coalesce(sum(clears) filter (where day = p_today), 0)::int as c_today, coalesce(sum(points) filter (where day = p_today), 0)::int as p_today_,
      coalesce(sum(clears) filter (where day >= v_week), 0)::int as c_week,  coalesce(sum(points) filter (where day >= v_week), 0)::int as p_week,
      sum(clears)::int as c_all, sum(points)::int as p_all,
      coalesce(sum(points) filter (where day = p_today - 1), 0)::int as p_yesterday
    from scored group by player_id
  ), games as (
    select r.game_id, r.player_id, r.score_kind as kind,
      -- a failed try (X/6) counts as one worse than the maximum
      jsonb_strip_nulls(jsonb_build_object('score', max(r.score) filter (where r.day = p_today),
        'value', avg(coalesce(r.score_value, r.score_max + 1)) filter (where r.day = p_today))) as today,
      jsonb_strip_nulls(jsonb_build_object('plays', count(*) filter (where r.day >= v_week),
        'value', round(avg(coalesce(r.score_value, r.score_max + 1)) filter (where r.day >= v_week), 2))) as week,
      jsonb_build_object('plays', count(*), 'value', round(avg(coalesce(r.score_value, r.score_max + 1)), 2)) as all_time
    from public.ql_records r
    where r.day <= p_today and r.share_text is not null and r.score_kind is not null and coalesce(r.score_value, r.score_max) is not null
    group by 1, 2, 3
  )
  select jsonb_build_object(
    'today', p_today,
    'players', coalesce((select jsonb_agg(jsonb_build_object(
        'playerId', p.id, 'name', p.name, 'avatar', p.avatar, 'color', p.color,
        'today', jsonb_build_object('clears', coalesce(t.c_today, 0), 'points', coalesce(t.p_today_, 0)),
        'week',  jsonb_build_object('clears', coalesce(t.c_week, 0),  'points', coalesce(t.p_week, 0)),
        'all',   jsonb_build_object('clears', coalesce(t.c_all, 0),   'points', coalesce(t.p_all, 0)),
        'yesterday', coalesce(t.p_yesterday, 0),
        'streak', coalesce((select max(len) from runs where player_id = p.id and last_day >= p_today - 1), 0),
        'bestStreak', coalesce((select max(len) from runs where player_id = p.id), 0)) order by p.created_at, p.id)
      from public.ql_players p left join totals t on t.player_id = p.id), '[]'::jsonb),
    'games', coalesce((select jsonb_agg(jsonb_build_object('gameId', g.game_id, 'playerId', g.player_id, 'kind', g.kind,
        'today', g.today, 'week', g.week, 'all', g.all_time) order by g.game_id, g.player_id) from games g), '[]'::jsonb)
  ) into v;
  return v;
end $$;

-- ───────────── writing your own progress ─────────────

create or replace function public.ql_mark(
  p_player text, p_game text, p_day date, p_at bigint, p_score text default null, p_score_kind text default null,
  p_score_value numeric default null, p_score_max numeric default null, p_puzzle_number integer default null, p_share_text text default null
) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_at bigint := least(p_at, (extract(epoch from now()) * 1000)::bigint + 600000); v_n integer;
begin
  perform private.require_writer(p_player);
  if p_day is null or p_day > current_date + 2 or p_day < current_date - 60 then raise exception 'day_out_of_range' using errcode = 'QL400'; end if;
  if (select count(*) from public.ql_records where player_id = p_player and day = p_day and game_id <> p_game) >= 200 then
    raise exception 'too_many_records' using errcode = 'QL400';
  end if;
  insert into public.ql_records as r (player_id, game_id, day, at, score, score_kind, score_value, score_max, puzzle_number, share_text)
  values (p_player, p_game, p_day, v_at, p_score, p_score_kind, p_score_value, p_score_max, p_puzzle_number, p_share_text)
  on conflict (player_id, game_id, day) do update set
    at = excluded.at, score = excluded.score, score_kind = excluded.score_kind, score_value = excluded.score_value,
    score_max = excluded.score_max, puzzle_number = excluded.puzzle_number, share_text = excluded.share_text
  where excluded.at >= r.at;
  get diagnostics v_n = row_count;
  return v_n > 0;
end $$;

create or replace function public.ql_unmark(p_player text, p_game text, p_day date, p_at bigint) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  perform private.require_writer(p_player);
  delete from public.ql_records where player_id = p_player and game_id = p_game and day = p_day and at <= p_at;
  get diagnostics v_n = row_count;
  return v_n > 0;
end $$;

create or replace function public.ql_set_favorites(p_player text, p_games text[]) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_writer(p_player);
  insert into public.ql_favorites (player_id, game_ids) values (p_player, p_games)
  on conflict (player_id) do update set game_ids = excluded.game_ids;
end $$;

-- ───────────── admin only ─────────────

create or replace function public.ql_admin_add_player(p_id text, p_name text, p_avatar text, p_color text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  lock table public.ql_players in share row exclusive mode; -- so two adds at once can't pass the limit
  if exists (select 1 from public.ql_players where id = p_id) then raise exception 'player_exists' using errcode = 'QL409'; end if;
  if (select count(*) from public.ql_players) >= 16 then raise exception 'too_many_players' using errcode = 'QL422'; end if;
  insert into public.ql_players (id, name, avatar, color) values (p_id, btrim(p_name), p_avatar, upper(p_color));
end $$;

create or replace function public.ql_admin_update_player(p_id text, p_name text default null, p_avatar text default null, p_color text default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.ql_players set name = coalesce(btrim(p_name), name), avatar = coalesce(p_avatar, avatar), color = coalesce(upper(p_color), color) where id = p_id;
  if not found then raise exception 'player_not_found' using errcode = 'QL404'; end if;
end $$;

-- Deletes the player, their history, and their emails' access. An admin's own email keeps admin access.
create or replace function public.ql_admin_remove_player(p_id text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  delete from public.ql_members where player_id = p_id and not is_admin;
  delete from public.ql_players where id = p_id;
  if not found then raise exception 'player_not_found' using errcode = 'QL404'; end if;
end $$;

create or replace function public.ql_admin_link_email(p_email text, p_player text) returns void language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(btrim(p_email)); v_other text;
begin
  perform private.require_admin();
  if not exists (select 1 from public.ql_players where id = p_player) then raise exception 'player_not_found' using errcode = 'QL404'; end if;
  select player_id into v_other from public.ql_members where email = v_email;
  if v_other is not null and v_other <> p_player then raise exception 'email_in_use' using errcode = 'QL409'; end if;
  insert into public.ql_members (email, player_id) values (v_email, p_player)
  on conflict (email) do update set player_id = excluded.player_id;
end $$;

-- Cuts access on that person's next request, on every device. Admins only lose the player link.
create or replace function public.ql_admin_unlink_email(p_email text) returns void language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(btrim(p_email));
begin
  perform private.require_admin();
  update public.ql_members set player_id = null where email = v_email and is_admin;
  delete from public.ql_members where email = v_email and not is_admin;
end $$;

-- ───────────── who may call what (Supabase grants everyone by default, so take that back first) ─────────────

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, n.nspname, p.proname
           from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where (n.nspname = 'public' and p.proname like 'ql\_%') or n.nspname = 'private' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
grant execute on function public.ql_keepalive() to anon;
