-- Comprueba que un usuario no alcanza las filas de otro, en las cinco tablas.
--
-- Se puede pegar en el SQL Editor de Supabase tantas veces como haga falta: crea
-- dos usuarios de prueba y lo deshace todo al terminar. Si algo falla, se detiene
-- con un error que empieza por "FALLO". Los tests ejecutan este mismo fichero.

begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'ana@example.invalid'),
  ('00000000-0000-4000-8000-00000000000b', 'berto@example.invalid');

do $$
declare
  ana constant uuid := '00000000-0000-4000-8000-00000000000a';
  berto constant uuid := '00000000-0000-4000-8000-00000000000b';
  row_id constant uuid := '00000000-0000-4000-8000-000000000001';
  other_id constant uuid := '00000000-0000-4000-8000-000000000002';
  -- Tabla, columnas propias y valores de una fila valida.
  samples constant text[][] := array[
    ['categories', 'label, color, icon, sort_order', $v$'Cafe', '#a16207', 'Coffee', 0$v$],
    ['spots',
     'google_place_id, lat, lng, coords_fetched_at, coords_updated_at, name, category_id, tags, notes, visited, city, country',
     $v$'place', 3.1, 101.7, 1, 1, 'Spot', '00000000-0000-4000-8000-000000000003', '{}', 'privado', false, '', ''$v$],
    ['photos', 'spot_id, caption, mime_type',
     $v$'00000000-0000-4000-8000-000000000003', '', 'image/png'$v$],
    ['trips', 'title, notes', $v$'Viaje', ''$v$],
    ['trip_stops', 'trip_id, spot_id, day_index, sort_order, notes',
     $v$'00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000003', 0, 0, ''$v$]
  ];
  sample text[];
  tab text;
  add_row text;
  affected bigint;
  allowed boolean;
begin
  foreach sample slice 1 in array samples loop
    tab := sample[1];
    -- $1 = user_id, $2 = id.
    add_row := format(
      'insert into public.%I (user_id, id, created_at, updated_at, %s) values ($1, $2, 1, 1, %s)',
      tab, sample[2], sample[3]);

    -- Ana guarda una fila y la ve.
    perform set_config('request.jwt.claims', json_build_object('sub', ana, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
    execute add_row using ana, row_id;
    execute format('select count(*) from public.%I', tab) into affected;
    if affected <> 1 then
      raise exception 'FALLO en %: su propietaria ve % filas en vez de 1', tab, affected;
    end if;

    -- Berto no la ve, ni la cambia, ni la borra.
    perform set_config('request.jwt.claims', json_build_object('sub', berto, 'role', 'authenticated')::text, true);
    execute format('select count(*) from public.%I', tab) into affected;
    if affected <> 0 then
      raise exception 'FALLO en %: se leen filas de otro usuario', tab;
    end if;
    execute format('update public.%I set updated_at = 2', tab);
    get diagnostics affected = row_count;
    if affected <> 0 then
      raise exception 'FALLO en %: se modifican filas de otro usuario', tab;
    end if;
    execute format('delete from public.%I', tab);
    get diagnostics affected = row_count;
    if affected <> 0 then
      raise exception 'FALLO en %: se borran filas de otro usuario', tab;
    end if;

    -- Tampoco puede crear una a nombre de Ana.
    begin
      execute add_row using ana, other_id;
      allowed := true;
    exception when insufficient_privilege then
      allowed := false;
    end;
    if allowed then
      raise exception 'FALLO en %: se crean filas a nombre de otro usuario', tab;
    end if;

    -- Si una suya con el mismo id, pero sin poder regalarsela a nadie.
    execute add_row using berto, row_id;
    begin
      execute format('update public.%I set user_id = $1, id = $2, updated_at = 2', tab) using ana, other_id;
      allowed := true;
    exception when insufficient_privilege then
      allowed := false;
    end;
    if allowed then
      raise exception 'FALLO en %: una fila se puede pasar a otro usuario', tab;
    end if;

    -- Vaciar la tabla se saltaria las politicas.
    if has_table_privilege('authenticated', format('public.%I', tab), 'truncate') then
      raise exception 'FALLO en %: un usuario puede vaciar la tabla entera', tab;
    end if;

    -- Sin sesion, con la clave publica a secas, no se llega ni a la tabla.
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    perform set_config('role', 'anon', true);
    begin
      execute format('select count(*) from public.%I', tab) into affected;
      allowed := true;
    exception when insufficient_privilege then
      allowed := false;
    end;
    if allowed then
      raise exception 'FALLO en %: se puede consultar sin iniciar sesion', tab;
    end if;

    -- La fila de Ana sigue intacta, y ella si puede cambiarla y borrarla.
    perform set_config('request.jwt.claims', json_build_object('sub', ana, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
    execute format('update public.%I set updated_at = 2 where updated_at = 1', tab);
    get diagnostics affected = row_count;
    if affected <> 1 then
      raise exception 'FALLO en %: su propietaria no puede modificarla', tab;
    end if;
    execute format('delete from public.%I', tab);
    get diagnostics affected = row_count;
    if affected <> 1 then
      raise exception 'FALLO en %: su propietaria no puede borrarla', tab;
    end if;

    perform set_config('role', 'none', true);
  end loop;
end
$$;

rollback;

select 'Correcto: cada usuario solo alcanza sus filas en las cinco tablas' as resultado;
