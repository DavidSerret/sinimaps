-- Espejo en la nube de las tablas locales. Ver "The cloud schema" en DECISIONS.md.
--
-- La clave primaria es (user_id, id). El id es siempre el que genera el cliente,
-- pero solo no basta: las categorias por defecto tienen ids fijos, iguales en
-- todas las instalaciones, y el segundo usuario no podria guardar las suyas.
--
-- Los instantes son milisegundos desde el epoch, igual que en el cliente. Asi
-- `updated_at` se compara sin redondeos ni conversiones.
--
-- No hay claves foraneas entre estas tablas: IndexedDB no las exige, y una fila
-- que alli es valida no debe quedarse sin subir por el orden en que llegue.

create table public.categories (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  created_at bigint not null,
  updated_at bigint not null,
  -- null = vivo. El 0 es el centinela de IndexedDB y aqui seria un error.
  deleted_at bigint check (deleted_at > 0),
  label text not null,
  color text not null,
  icon text not null,
  sort_order double precision not null,
  primary key (user_id, id)
);

-- RESTRICCION LEGAL (DECISIONS.md): de Google Places solo pueden estar aqui
-- google_place_id y las coordenadas, estas ultimas 30 dias como mucho.
create table public.spots (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint check (deleted_at > 0),
  google_place_id text not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  coords_fetched_at bigint not null,
  place_missing_since bigint,
  name text not null,
  category_id uuid not null,
  tags text[] not null,
  notes text not null,
  personal_rating double precision check (personal_rating between 0 and 5),
  visited boolean not null,
  city text not null,
  country text not null,
  primary key (user_id, id)
);

-- Solo los datos de la foto. La imagen no va en la tabla: ver DECISIONS.md.
create table public.photos (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint check (deleted_at > 0),
  spot_id uuid not null,
  caption text not null,
  mime_type text not null,
  primary key (user_id, id)
);

create table public.trips (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint check (deleted_at > 0),
  title text not null,
  start_date bigint,
  end_date bigint,
  notes text not null,
  primary key (user_id, id)
);

create table public.trip_stops (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint check (deleted_at > 0),
  trip_id uuid not null,
  spot_id uuid not null,
  day_index integer not null check (day_index >= 0),
  sort_order double precision not null,
  arrival_time text,
  notes text not null,
  primary key (user_id, id)
);

-- Seguridad. La clave del cliente es publica, asi que esto es lo unico que separa
-- los datos de un usuario de los de otro.

alter table public.categories enable row level security;
alter table public.spots enable row level security;
alter table public.photos enable row level security;
alter table public.trips enable row level security;
alter table public.trip_stops enable row level security;

-- Se parte de cero porque, segun el proyecto, Supabase concede todo por defecto,
-- incluido TRUNCATE, que se salta las politicas. Sin sesion (anon) no hay nada.
revoke all on public.categories, public.spots, public.photos, public.trips, public.trip_stops
  from anon, authenticated;
grant select, insert, update, delete
  on public.categories, public.spots, public.photos, public.trips, public.trip_stops
  to authenticated;

-- `for all` cubre leer, insertar, actualizar y borrar. `using` decide que filas
-- existentes se alcanzan; `with check`, como pueden quedar las que se escriben.
create policy "Solo las filas propias" on public.categories for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Solo las filas propias" on public.spots for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Solo las filas propias" on public.photos for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Solo las filas propias" on public.trips for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Solo las filas propias" on public.trip_stops for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
