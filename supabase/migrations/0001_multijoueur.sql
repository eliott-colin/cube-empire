-- Empire Cubique : schéma multijoueur (Supabase / PostgreSQL)
-- Principe : aucune écriture directe sur les tables de jeu. Toutes les mutations
-- passent par des fonctions RPC SECURITY DEFINER qui contrôlent l'identité de
-- l'appelant (auth.uid()), le statut de la partie et la version (verrou optimiste).

-- ---------------------------------------------------------------------------
-- Profils
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[A-Za-z0-9_-]{3,20}$'),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Profils lisibles par les joueurs connectés"
  on public.profiles for select to authenticated using (true);

create policy "Chacun modifie son propre profil"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, username)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'username', 'joueur_' || substr(new.id::text, 1, 8))
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Parties
-- ---------------------------------------------------------------------------
create table public.games (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'lobby' check (status in ('lobby', 'active', 'finished')),
  mode text not null check (mode in ('glory', 'domination')),
  max_players int not null check (max_players between 2 and 12),
  max_turns int not null default 30 check (max_turns between 10 and 100),
  state jsonb,
  version int not null default 0,
  current_user_id uuid references public.profiles (id),
  winner_id uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.game_players (
  game_id uuid not null references public.games (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  seat int not null,
  tribe text not null check (tribe in ('montagnards','sylvains','nomades','insulaires','batisseurs','chasseurs','givrins')),
  joined_at timestamptz not null default now(),
  primary key (game_id, user_id),
  unique (game_id, seat)
);

create index games_status_idx on public.games (status);
create index game_players_user_idx on public.game_players (user_id);

alter table public.games enable row level security;
alter table public.game_players enable row level security;

-- Lecture : salons ouverts visibles par tous les connectés ; parties en cours
-- visibles uniquement par leurs participants.
create policy "Lecture des parties"
  on public.games for select to authenticated
  using (
    status = 'lobby'
    or exists (
      select 1 from public.game_players gp
      where gp.game_id = games.id and gp.user_id = (select auth.uid())
    )
  );

create policy "Lecture des participants"
  on public.game_players for select to authenticated using (true);

-- Aucune politique INSERT/UPDATE/DELETE : les écritures passent par les RPC ci-dessous.

-- ---------------------------------------------------------------------------
-- RPC
-- ---------------------------------------------------------------------------
create function public.create_game(p_mode text, p_max_players int, p_max_turns int, p_tribe text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentification requise'; end if;
  insert into public.games (host_id, mode, max_players, max_turns)
  values (auth.uid(), p_mode, p_max_players, p_max_turns)
  returning id into v_id;
  insert into public.game_players (game_id, user_id, seat, tribe) values (v_id, auth.uid(), 0, p_tribe);
  return v_id;
end;
$$;

create function public.join_game(p_game uuid, p_tribe text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.games;
  n int;
begin
  if auth.uid() is null then raise exception 'Authentification requise'; end if;
  select * into g from public.games where id = p_game for update;
  if not found or g.status <> 'lobby' then raise exception 'Salon indisponible'; end if;
  if exists (select 1 from public.game_players where game_id = p_game and user_id = auth.uid()) then
    update public.game_players set tribe = p_tribe where game_id = p_game and user_id = auth.uid();
    return;
  end if;
  select count(*) into n from public.game_players where game_id = p_game;
  if n >= g.max_players then raise exception 'Salon complet'; end if;
  insert into public.game_players (game_id, user_id, seat, tribe)
  values (p_game, auth.uid(), (select coalesce(max(seat), -1) + 1 from public.game_players where game_id = p_game), p_tribe);
end;
$$;

create function public.leave_game(p_game uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.games;
begin
  select * into g from public.games where id = p_game for update;
  if not found or g.status <> 'lobby' then raise exception 'Impossible de quitter une partie lancée'; end if;
  if g.host_id = auth.uid() then
    delete from public.games where id = p_game;
  else
    delete from public.game_players where game_id = p_game and user_id = auth.uid();
  end if;
end;
$$;

create function public.start_game(p_game uuid, p_state jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.games;
  n int;
  first_user uuid;
begin
  select * into g from public.games where id = p_game for update;
  if not found or g.host_id <> auth.uid() then raise exception 'Seul l''hôte peut lancer la partie'; end if;
  if g.status <> 'lobby' then raise exception 'Partie déjà lancée'; end if;
  select count(*) into n from public.game_players where game_id = p_game;
  if n < 2 then raise exception 'Deux joueurs minimum'; end if;
  if jsonb_array_length(p_state -> 'players') <> n then raise exception 'État initial incohérent'; end if;
  select user_id into first_user from public.game_players where game_id = p_game and seat = 0;
  update public.games
     set state = p_state, status = 'active', version = 1,
         current_user_id = first_user, updated_at = now()
   where id = p_game;
end;
$$;

create function public.submit_turn(p_game uuid, p_version int, p_state jsonb)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.games;
  next_seat int;
  next_user uuid;
  winner_seat int;
  winner_user uuid;
begin
  select * into g from public.games where id = p_game for update;
  if not found or g.status <> 'active' then raise exception 'Partie inactive'; end if;
  if g.current_user_id is distinct from auth.uid() then raise exception 'Ce n''est pas votre tour'; end if;
  if g.version <> p_version then raise exception 'Version obsolète, rechargez la partie'; end if;
  if (p_state ->> 'turn')::int < (g.state ->> 'turn')::int then raise exception 'Tour incohérent'; end if;
  if jsonb_array_length(p_state -> 'players') <> jsonb_array_length(g.state -> 'players') then
    raise exception 'Nombre de joueurs incohérent';
  end if;

  next_seat := (p_state ->> 'currentPlayer')::int;
  select user_id into next_user from public.game_players where game_id = p_game and seat = next_seat;

  if p_state ->> 'winner' is not null then
    winner_seat := (p_state ->> 'winner')::int;
    select user_id into winner_user from public.game_players where game_id = p_game and seat = winner_seat;
  end if;

  update public.games
     set state = p_state,
         version = g.version + 1,
         current_user_id = case when winner_user is null then next_user else null end,
         status = case when p_state ->> 'winner' is not null then 'finished' else 'active' end,
         winner_id = winner_user,
         updated_at = now()
   where id = p_game;
  return g.version + 1;
end;
$$;

revoke execute on function public.create_game, public.join_game, public.leave_game,
  public.start_game, public.submit_turn from public, anon;
grant execute on function public.create_game, public.join_game, public.leave_game,
  public.start_game, public.submit_turn to authenticated;

-- Temps réel : notifications de changement sur les parties (RLS appliquée).
alter publication supabase_realtime add table public.games;
alter publication supabase_realtime add table public.game_players;
