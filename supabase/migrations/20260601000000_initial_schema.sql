-- Schema reconstructed from the application code and a data export, so the
-- project can run locally with `supabase start`. Row Level Security is enabled:
-- reference data is readable by everyone, user data is writable only by its owner.
-- Server actions that need cross-user access use the service-role client.

create table public.equipos (
  id             integer primary key,
  nombre         text not null,
  codigo_bandera text not null,
  grupo          text not null,
  confederacion  text
);

create table public.jugadores (
  id               integer primary key,
  equipo_id        integer not null references public.equipos(id),
  nombre           text not null,
  apellidos        text not null default '',
  posicion         text not null check (posicion in ('portero', 'defensa', 'centrocampista', 'delantero')),
  numero_dorsal    integer,
  fecha_nacimiento date,
  club             text,
  es_capitan       boolean not null default false,
  foto_url         text,
  created_at       timestamptz not null default now()
);

create table public.partidos (
  id                      integer primary key,
  equipo_local_id         integer references public.equipos(id),
  equipo_visitante_id     integer references public.equipos(id),
  fecha                   timestamptz,
  fase                    text not null,          -- 'Fase de Grupos', 'R32', 'R16', 'QF', 'SF', 'P3', 'F'
  grupo                   text,
  jornada                 integer,                -- matchday in the group stage, slot inside a knockout round
  sede                    text,
  estado                  text not null default 'pendiente',
  goles_local_oficial     integer,
  goles_visitante_oficial integer
);

-- One row per auth user, created by the trigger below.
create table public.usuarios (
  id                uuid primary key references auth.users(id) on delete cascade,
  nombre            text not null,
  email             text,
  puntos_totales    integer not null default 0,
  mvp_predicho      integer,
  goleador_predicho integer
);

create table public.predicciones (
  id               uuid primary key default gen_random_uuid(),
  usuario_id       uuid not null references public.usuarios(id) on delete cascade,
  partido_id       integer not null references public.partidos(id),
  resultado        text not null check (resultado in ('L', 'X', 'V')),
  goles_local      integer,
  goles_visitante  integer,
  puntos_obtenidos integer not null default 0,
  unique (usuario_id, partido_id)
);

create table public.clasificaciones_grupos (
  usuario_id uuid not null references public.usuarios(id) on delete cascade,
  grupo      text not null,
  equipo_id  integer not null references public.equipos(id),
  posicion   integer not null check (posicion between 1 and 4),
  primary key (usuario_id, grupo, posicion)
);

create table public.ranking_terceros (
  usuario_id uuid not null references public.usuarios(id) on delete cascade,
  equipo_id  integer not null references public.equipos(id),
  posicion   integer not null,
  primary key (usuario_id, posicion)
);

create table public.predicciones_bracket (
  usuario_id        uuid not null references public.usuarios(id) on delete cascade,
  ronda             text not null,
  slot              integer not null,
  ganador_equipo_id integer references public.equipos(id),
  goles_local       integer,
  goles_visitante   integer,
  updated_at        timestamptz not null default now(),
  primary key (usuario_id, ronda, slot)
);

create table public.predicciones_marcadores_ko (
  usuario_id      uuid not null references public.usuarios(id) on delete cascade,
  ronda           text not null,
  slot            integer not null,
  goles_local     integer not null,
  goles_visitante integer not null,
  enviado_at      timestamptz not null default now(),
  primary key (usuario_id, ronda, slot)
);

create table public.predicciones_extras (
  usuario_id            uuid primary key references public.usuarios(id) on delete cascade,
  campeon_equipo_id     integer references public.equipos(id),
  pichichi_jugador_id   integer references public.jugadores(id),
  mvp_jugador_id        integer references public.jugadores(id),
  guante_oro_jugador_id integer references public.jugadores(id),
  joven_jugador_id      integer references public.jugadores(id),
  best_xi               jsonb,                    -- { "GK": playerId, "LI": ..., "DC": ... }
  updated_at            timestamptz not null default now()
);

-- Single-row table (id = 1) with the official tournament awards.
create table public.resultados_oficiales (
  id                    integer primary key,
  campeon_equipo_id     integer references public.equipos(id),
  subcampeon_equipo_id  integer references public.equipos(id),
  tercer_puesto_id      integer references public.equipos(id),
  pichichi_jugador_id   integer references public.jugadores(id),
  mvp_jugador_id        integer references public.jugadores(id),
  guante_oro_jugador_id integer references public.jugadores(id),
  joven_jugador_id      integer references public.jugadores(id),
  best_xi               jsonb,
  updated_at            timestamptz not null default now()
);

-- Official winner of every knockout slot, used to score bracket predictions.
create table public.resultados_bracket (
  ronda             text not null,
  slot              integer not null,
  ganador_equipo_id integer not null references public.equipos(id),
  primary key (ronda, slot)
);

-- Create the public profile when an auth user is created (the app creates users
-- through the admin API, so the profile name comes from the email).
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.usuarios (id, nombre, email)
  values (new.id, split_part(new.email, '@', 1), new.email);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Row Level Security ----------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['equipos','jugadores','partidos','resultados_oficiales','resultados_bracket']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "read %1$s" on public.%1$I for select using (true)', t);
  end loop;

  foreach t in array array['usuarios','predicciones','clasificaciones_grupos','ranking_terceros',
                           'predicciones_bracket','predicciones_marcadores_ko','predicciones_extras']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "read %1$s" on public.%1$I for select to authenticated using (true)', t);
  end loop;

  foreach t in array array['predicciones','clasificaciones_grupos','ranking_terceros',
                           'predicciones_bracket','predicciones_marcadores_ko','predicciones_extras']
  loop
    execute format('create policy "write own %1$s" on public.%1$I for all to authenticated
                    using (usuario_id = auth.uid()) with check (usuario_id = auth.uid())', t);
  end loop;
end $$;
