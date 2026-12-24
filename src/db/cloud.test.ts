// @vitest-environment node
/**
 * Las migraciones de Supabase, ejecutadas en un Postgres de verdad (PGlite).
 *
 * De Supabase solo se imita lo que las migraciones usan: los roles, `auth.users`,
 * `auth.uid()` y sus permisos por defecto, que conceden todo a todos.
 */
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import {
  CATEGORY_COLUMNS,
  PHOTO_COLUMNS,
  SPOT_COLUMNS,
  TRIP_COLUMNS,
  TRIP_STOP_COLUMNS,
  fromRemote,
  toPhotoRecord,
  toRemote,
} from './remoteRows'
import type { SpotRow } from './rows'
import { toSpot } from './rows'
import type { Spot } from './types'

const migrations = import.meta.glob<string>('../../supabase/migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const checks = import.meta.glob<string>('../../supabase/checks/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const CHECK = Object.values(checks).join('\n')

const TABLES = {
  categories: CATEGORY_COLUMNS,
  spots: SPOT_COLUMNS,
  photos: PHOTO_COLUMNS,
  trips: TRIP_COLUMNS,
  trip_stops: TRIP_STOP_COLUMNS,
}
const NAMES = Object.keys(TABLES)
const USER = '11111111-1111-4111-8111-111111111111'

const SUPABASE = `
  create role anon;
  create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select (nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
`

let pg: PGlite

beforeAll(async () => {
  pg = await PGlite.create()
  await pg.exec(SUPABASE)
  for (const [, sql] of Object.entries(migrations).sort(([a], [b]) => a.localeCompare(b))) {
    await pg.exec(sql)
  }
  await pg.query('insert into auth.users (id) values ($1)', [USER])
}, 60_000)

afterAll(async () => {
  await pg.close()
})

/** Estropea algo, comprueba que la verificacion lo detecta y lo deja como estaba. */
async function expectDetected(breakIt: string, message: RegExp) {
  // La verificacion abre su propia transaccion; aqui se envuelve para deshacer.
  const inner = CHECK.replace(/^begin;$/mu, '').replace(/^rollback;$/mu, '')
  await pg.exec('begin')
  try {
    await pg.exec(breakIt)
    await expect(pg.exec(inner)).rejects.toThrow(message)
  } finally {
    await pg.exec('rollback')
  }
}

describe('seguridad a nivel de fila', () => {
  it('un usuario no alcanza las filas de otro, y no queda rastro de la prueba', async () => {
    const results = await pg.exec(CHECK)

    expect(results.at(-1)?.rows).toEqual([
      { resultado: 'Correcto: cada usuario solo alcanza sus filas en las cinco tablas' },
    ])
    const { rows } = await pg.query('select id from auth.users')
    expect(rows).toEqual([{ id: USER }])
  })

  // Sin esto, una verificacion que nunca fallase pareceria igual de buena.
  it.each(NAMES)('la verificación detecta una %s desprotegida', async (table) => {
    await expectDetected(
      `alter table public.${table} disable row level security`,
      new RegExp(`FALLO en ${table}: se leen filas`),
    )
    await expectDetected(
      `create policy abierta on public.${table} for insert to authenticated with check (true)`,
      new RegExp(`FALLO en ${table}: se crean filas`),
    )
    await expectDetected(
      `create policy abierta on public.${table} for update to authenticated using (user_id = auth.uid()) with check (true)`,
      new RegExp(`FALLO en ${table}: una fila se puede pasar`),
    )
    await expectDetected(
      `grant select on public.${table} to anon`,
      new RegExp(`FALLO en ${table}: se puede consultar sin iniciar`),
    )
    await expectDetected(
      `grant truncate on public.${table} to authenticated`,
      new RegExp(`FALLO en ${table}: un usuario puede vaciar`),
    )
  })

  it('no hay más tablas públicas que las cinco comprobadas', async () => {
    const { rows } = await pg.query<{ name: string }>(
      `select table_name as name from information_schema.tables where table_schema = 'public'`,
    )
    expect(rows.map((row) => row.name).sort()).toEqual([...NAMES].sort())
  })
})

describe('frontera con el cliente', () => {
  it.each(Object.entries(TABLES))('las columnas de %s son las del cliente', async (table, map) => {
    const { rows } = await pg.query<{ name: string }>(
      `select column_name as name from information_schema.columns
       where table_schema = 'public' and table_name = $1`,
      [table],
    )
    expect(rows.map((row) => row.name).sort()).toEqual(['user_id', ...Object.values(map)].sort())
  })

  const DISK: SpotRow = {
    id: '3ca02664-ad48-47a6-a899-834a2c2eea2d',
    createdAt: 1_798_000_000_123,
    updatedAt: 1_798_000_000_457,
    deletedAt: 0,
    googlePlaceId: 'ChIJ',
    lat: 3.157812345678901,
    lng: 101.71170000000001,
    coordsFetchedAt: 1_798_000_000_001,
    placeMissingSince: null,
    name: 'Las Torres',
    categoryId: '94798877-946f-4198-a2e1-842665033f95',
    tags: ['vistas', 'con "comillas", y coma'],
    notes: 'Al atardecer ñ 🌇\nsegunda línea',
    personalRating: 4.5,
    visited: 1,
    city: '',
    country: '',
  }

  async function insertSpot(row: Record<string, unknown>) {
    const columns = Object.keys(row)
    await pg.query(
      `insert into spots (user_id, ${columns.join(', ')})
       values ('${USER}', ${columns.map((_, index) => `$${String(index + 1)}`).join(', ')})`,
      Object.values(row),
    )
  }

  it.each([
    ['vivo', 0, null],
    ['borrado', 1_798_000_000_457, 1_798_000_000_457],
  ])('un spot %s vuelve de Postgres idéntico, con null y booleano', async (_, disk, remote) => {
    const spot = toSpot({ ...DISK, deletedAt: disk })
    await pg.exec('begin')
    try {
      await insertSpot(toRemote(SPOT_COLUMNS, spot))
      const { rows } = await pg.query('select * from spots')

      expect(rows[0]).toMatchObject({ user_id: USER, visited: true, deleted_at: remote })
      const back = fromRemote<Spot, typeof SPOT_COLUMNS>(SPOT_COLUMNS, rows[0] as never)
      expect(back).toEqual(spot)
    } finally {
      await pg.exec('rollback')
    }
  })

  it('un centinela de IndexedDB que se cuele se rechaza', async () => {
    const leaked = { ...toRemote(SPOT_COLUMNS, toSpot(DISK)), deleted_at: 0 }
    await expect(insertSpot(leaked)).rejects.toThrow(/deleted_at/)
  })

  it('de un registro solo suben las columnas enumeradas', () => {
    const extra = { ...toSpot(DISK), formattedAddress: 'KLCC' }
    expect(toRemote(SPOT_COLUMNS, extra as Spot)).not.toHaveProperty('formattedAddress')
  })

  it('de una foto sube su tipo, no la imagen', () => {
    const { id, createdAt, updatedAt } = DISK
    const photo = { id, createdAt, updatedAt, deletedAt: null, spotId: id, caption: 'Desde abajo' }
    const record = toPhotoRecord({ ...photo, blob: new Blob(['x'], { type: 'image/png' }) })
    expect(record).toEqual({ ...photo, mimeType: 'image/png' })
  })
})
