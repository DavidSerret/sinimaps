-- Sincronizacion: reloj propio para las coordenadas, orden de llegada al servidor
-- y ultima escritura gana. Ver "Syncing between devices" en DECISIONS.md.
--
-- Las fotos no estan: todavia no se sincronizan.

-- Orden en que las filas llegan al servidor. El cursor de cada dispositivo es el
-- ultimo numero que ha visto. No sirve `updated_at`: es la hora de cada
-- dispositivo, y un cambio hecho sin red llega con una fecha ya pasada.
create sequence public.sync_seq;
revoke all on sequence public.sync_seq from public, anon, authenticated;
grant usage on sequence public.sync_seq to authenticated;

alter table public.categories
  add column server_seq bigint not null default nextval('public.sync_seq');
alter table public.spots
  add column server_seq bigint not null default nextval('public.sync_seq');
alter table public.trips
  add column server_seq bigint not null default nextval('public.sync_seq');
alter table public.trip_stops
  add column server_seq bigint not null default nextval('public.sync_seq');

create index categories_sync on public.categories (user_id, server_seq);
create index spots_sync on public.spots (user_id, server_seq);
create index trips_sync on public.trips (user_id, server_seq);
create index trip_stops_sync on public.trip_stops (user_id, server_seq);

-- El reloj de lat, lng, coords_fetched_at y place_missing_since: lo que cambia el
-- refresco automatico, que asi no compite con lo que edita el usuario.
alter table public.spots add column coords_updated_at bigint;
update public.spots
  set coords_updated_at = greatest(coords_fetched_at, coalesce(place_missing_since, 0));
alter table public.spots alter column coords_updated_at set not null;

-- Numera la fila. El cerrojo hace que las escrituras de un mismo usuario se
-- confirmen en orden: sin el, un dispositivo podria ver el 6 antes que el 5 y no
-- bajar nunca el 5.
create function public.next_server_seq(owner uuid) returns bigint
language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(owner::text, 0));
  return nextval('public.sync_seq');
end
$$;
revoke all on function public.next_server_seq(uuid) from public, anon;
grant execute on function public.next_server_seq(uuid) to authenticated;

-- Una escritura mas antigua que lo guardado, o igual, se ignora.
create function public.keep_latest() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.updated_at <= old.updated_at then
    return null;
  end if;
  new.server_seq := public.next_server_seq(new.user_id);
  return new;
end
$$;

-- Lo mismo para los spots, con dos relojes: el contenido y las coordenadas se
-- deciden por separado. Si apuntan a sitios distintos, las coordenadas van con el
-- contenido, porque son las de ese sitio. La misma regla esta en src/db/merge.ts.
create function public.keep_latest_spot() returns trigger
language plpgsql set search_path = '' as $$
declare
  incoming public.spots := new;
  content_wins boolean;
  coords_win boolean;
begin
  if tg_op = 'UPDATE' then
    content_wins := incoming.updated_at > old.updated_at;
    coords_win := case
      when incoming.google_place_id = old.google_place_id
        then incoming.coords_updated_at > old.coords_updated_at
      else content_wins
    end;
    if not content_wins and not coords_win then
      return null;
    end if;
    if not content_wins then
      new := old;
    end if;
    if coords_win then
      new.lat := incoming.lat;
      new.lng := incoming.lng;
      new.coords_fetched_at := incoming.coords_fetched_at;
      new.place_missing_since := incoming.place_missing_since;
      new.coords_updated_at := incoming.coords_updated_at;
    else
      new.lat := old.lat;
      new.lng := old.lng;
      new.coords_fetched_at := old.coords_fetched_at;
      new.place_missing_since := old.place_missing_since;
      new.coords_updated_at := old.coords_updated_at;
    end if;
  end if;
  new.server_seq := public.next_server_seq(new.user_id);
  return new;
end
$$;

create trigger keep_latest before insert or update on public.categories
  for each row execute function public.keep_latest();
create trigger keep_latest before insert or update on public.trips
  for each row execute function public.keep_latest();
create trigger keep_latest before insert or update on public.trip_stops
  for each row execute function public.keep_latest();
create trigger keep_latest before insert or update on public.spots
  for each row execute function public.keep_latest_spot();
