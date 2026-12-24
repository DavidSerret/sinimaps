// @vitest-environment node
/**
 * Dos dispositivos, cada uno con su IndexedDB, sincronizando con el mismo Postgres
 * a traves del cliente de Supabase real. Solo se sustituye la red.
 */
import type { PGlite } from '@electric-sql/pglite'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@supabase/supabase-js'
import Dexie from 'dexie'
import { IDBFactory } from 'fake-indexeddb'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { CATEGORY_ID_BAR, CATEGORY_ID_CAFE } from '../db/seed'
import type { Spot } from '../db/types'
import { MIGRATIONS, createCloud, serveCloud } from '../test-support/cloud'

const ANA = '11111111-1111-4111-8111-111111111111'
const BERTO = '22222222-2222-4222-8222-222222222222'
const DAY = 24 * 60 * 60 * 1000
const START = Date.UTC(2026, 11, 1)

let pg: PGlite
/** La hora de todos los dispositivos. Cada test la adelanta a mano. */
let clock = START

const originalIndexedDB = Dexie.dependencies.indexedDB

/** Una instalacion de la app: su propia copia de los modulos sobre su propia base. */
async function openDevice(userId = ANA, factory = new IDBFactory()) {
  vi.resetModules()
  Dexie.dependencies.indexedDB = factory
  const { db } = await import('../db/client')
  const repositories = await import('../db/repositories')
  const sync = await import('../db/repositories/sync')
  const { syncOnce } = await import('./engine')
  const { createSupabaseRemote } = await import('./supabaseRemote')
  await db.open()

  const connect = (user: string, network = serveCloud(pg, user)) =>
    createSupabaseRemote(
      createClient('https://proyecto.supabase.co', 'clave', {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { fetch: network },
      }) as SupabaseClient,
      user,
    )

  return {
    ...repositories,
    ...sync,
    db,
    sync: (network?: typeof fetch) => syncOnce(connect(userId, network), userId),
    syncAs: (user: string) => syncOnce(connect(user), user),
    /** Cierra la app y la vuelve a abrir. */
    reload: () => {
      db.close()
      return openDevice(userId, factory)
    },
    pending: async () => (await sync.countPending()).count,
  }
}
type Device = Awaited<ReturnType<typeof openDevice>>

const opened: Device[] = []
async function device(userId = ANA) {
  const created = await openDevice(userId)
  opened.push(created)
  return created
}

function sample(name: string, googlePlaceId = 'place-petronas') {
  return { googlePlaceId, lat: 3.1578, lng: 101.7117, name, categoryId: CATEGORY_ID_CAFE }
}

const urlOf = (input: RequestInfo | URL) =>
  input instanceof Request ? input.url : input.toString()

const names = async (from: Device) => (await from.listSpots()).map((spot) => spot.name).sort()

/** Todo lo que se sincroniza, tal y como esta en disco. */
async function contents({ db }: Device) {
  const read = (name: string) => db.table(name).orderBy('id').toArray()
  return {
    categories: await read('categories'),
    spots: await read('spots'),
    trips: await read('trips'),
    tripStops: await read('tripStops'),
  }
}

/** Todos al dia: el primero vuelve a bajar lo que subieron los demas. */
async function syncAll(...devices: Device[]) {
  for (const each of [...devices, ...devices]) {
    await each.sync()
  }
}

beforeAll(async () => {
  pg = await createCloud()
  await pg.query('insert into auth.users (id) values ($1), ($2)', [ANA, BERTO])
}, 60_000)

afterAll(async () => {
  Dexie.dependencies.indexedDB = originalIndexedDB
  await pg.close()
})

beforeEach(async () => {
  clock = START
  vi.spyOn(Date, 'now').mockImplementation(() => clock)
  await pg.exec('truncate categories, spots, photos, trips, trip_stops')
})

afterEach(() => {
  for (const { db } of opened.splice(0)) {
    db.close()
  }
  vi.restoreAllMocks()
})

describe('primera sincronización', () => {
  it('lo que solo existe en un lado acaba en los dos, sin perder nada', async () => {
    const phone = await device()
    const laptop = await device()
    const spot = await phone.createSpot(sample('Del móvil'))
    const trip = await phone.createTrip({ title: 'Malasia' })
    await phone.createTripStop({ tripId: trip.id, spotId: spot.id, dayIndex: 0 })
    await laptop.createSpot(sample('Del portátil', 'place-batu'))

    await syncAll(phone, laptop)

    expect(await names(phone)).toEqual(['Del móvil', 'Del portátil'])
    expect(await contents(laptop)).toEqual(await contents(phone))
    expect((await contents(laptop)).trips).toHaveLength(1)
    expect((await contents(laptop)).tripStops).toHaveLength(1)
    expect(await phone.pending()).toBe(0)
    expect(await laptop.pending()).toBe(0)
  })

  it('las categorías por defecto no se duplican y gana la editada más tarde', async () => {
    const phone = await device()
    const laptop = await device()
    const total = await phone.db.categories.count()
    await phone.updateCategory(CATEGORY_ID_CAFE, { label: 'Antes' })
    await phone.updateCategory(CATEGORY_ID_BAR, { label: 'Solo en el móvil' })
    clock += 1000
    await laptop.updateCategory(CATEGORY_ID_CAFE, { label: 'Después' })

    await syncAll(phone, laptop)

    for (const each of [phone, laptop]) {
      expect(await each.db.categories.count()).toBe(total)
      expect((await each.db.categories.get(CATEGORY_ID_CAFE))?.label).toBe('Después')
      expect((await each.db.categories.get(CATEGORY_ID_BAR))?.label).toBe('Solo en el móvil')
    }
  })

  it('con más filas que un lote y que una página llegan todas', async () => {
    const phone = await device()
    const laptop = await device()
    await phone.createSpots(
      Array.from({ length: 1001 }, (_, i) => sample('Spot', `p-${String(i)}`)),
    )

    await phone.sync()
    await laptop.sync()

    expect(await laptop.db.spots.count()).toBe(1001)
  })
})

describe('última escritura gana', () => {
  async function shared() {
    const phone = await device()
    const laptop = await device()
    const { id } = await phone.createSpot(sample('Original'))
    await syncAll(phone, laptop)
    return { phone, laptop, id }
  }

  it.each(['el primero en sincronizar', 'el último en sincronizar'])(
    'cuando la edición más reciente es de %s',
    async (who) => {
      const { phone, laptop, id } = await shared()
      const newest = who === 'el primero en sincronizar' ? phone : laptop
      const oldest = newest === phone ? laptop : phone
      clock += 1000
      await oldest.updateSpot(id, { notes: 'vieja' })
      clock += 1000
      await newest.updateSpot(id, { notes: 'nueva' })

      await syncAll(phone, laptop)

      expect((await phone.getSpot(id))?.notes).toBe('nueva')
      expect((await laptop.getSpot(id))?.notes).toBe('nueva')
    },
  )

  it('con la misma hora, todos acaban con la misma versión', async () => {
    const { phone, laptop, id } = await shared()
    clock += 1000
    await phone.updateSpot(id, { notes: 'móvil' })
    await laptop.updateSpot(id, { notes: 'portátil' })

    await syncAll(phone, laptop)

    expect((await phone.getSpot(id))?.notes).toBe('móvil')
    expect(await contents(laptop)).toEqual(await contents(phone))
  })

  it('un borrado se propaga, y restaurar también', async () => {
    const { phone, laptop, id } = await shared()
    clock += 1000
    await phone.softDeleteSpot(id)
    await syncAll(phone, laptop)

    expect(await laptop.listSpots()).toEqual([])
    expect(await laptop.getSpotIncludingDeleted(id)).toBeDefined()

    clock += 1000
    await laptop.restoreSpot(id)
    await syncAll(phone, laptop)
    expect(await names(phone)).toEqual(['Original'])
  })

  it('un cambio hecho sin red y subido tarde llega a quien ya había sincronizado', async () => {
    const { phone, laptop, id } = await shared()
    clock += 1000
    await phone.updateSpot(id, { notes: 'sin red' })
    clock += DAY
    await laptop.createSpot(sample('Posterior', 'place-batu'))
    await laptop.sync()

    await phone.sync()
    await laptop.sync()

    expect((await laptop.getSpot(id))?.notes).toBe('sin red')
  })
})

describe('incremental', () => {
  it('sin cambios no sube nada, y solo baja lo posterior al cursor', async () => {
    const phone = await device()
    const laptop = await device()
    await syncAll(phone, laptop)
    const { id } = await laptop.createSpot(sample('Nuevo'))
    await laptop.sync()

    const uploads: string[] = []
    let downloaded: unknown[] = []
    const cloud = serveCloud(pg, ANA)
    await phone.sync(async (input, init) => {
      const response = await cloud(input, init)
      if (init?.method === 'POST') {
        uploads.push(urlOf(input))
      } else {
        downloaded = downloaded.concat(await response.clone().json())
      }
      return response
    })

    expect(uploads).toEqual([])
    expect(downloaded).toEqual([expect.objectContaining({ id })])
  })
})

describe('sin conexión', () => {
  const offline: typeof fetch = () => Promise.reject(new TypeError('Failed to fetch'))

  it('lo pendiente sobrevive a recargar y sube al volver la red', async () => {
    const laptop = await device()
    let phone = await device()
    await syncAll(phone, laptop)
    const { id } = await phone.createSpot(sample('En el avión'))
    await phone.updateSpot(id, { notes: 'ventanilla' })

    await expect(phone.sync(offline)).rejects.toMatchObject({ kind: 'network' })
    expect(await phone.pending()).toBe(1)

    phone = await phone.reload()
    opened.push(phone)
    expect(await phone.pending()).toBe(1)
    await phone.sync()
    await laptop.sync()

    expect(await phone.pending()).toBe(0)
    expect((await laptop.getSpot(id))?.notes).toBe('ventanilla')
  })

  it('si la app se cierra tras subir y antes de anotarlo, repetir no duplica nada', async () => {
    const phone = await device()
    await phone.createSpot(sample('Uno'))
    const cloud = serveCloud(pg, ANA)

    // El servidor lo guarda, pero la respuesta no llega.
    await expect(
      phone.sync(async (input, init) => {
        await cloud(input, init)
        throw new TypeError('Failed to fetch')
      }),
    ).rejects.toMatchObject({ kind: 'network' })
    await phone.sync()

    expect(await phone.pending()).toBe(0)
    expect((await pg.query('select id from spots')).rows).toHaveLength(1)
  })

  it('lo editado mientras se subía sigue pendiente', async () => {
    const phone = await device()
    const { id } = await phone.createSpot(sample('Uno'))
    const cloud = serveCloud(pg, ANA)
    let edited = false

    await phone.sync(async (input, init) => {
      const response = await cloud(input, init)
      if (!edited && init?.method === 'POST' && urlOf(input).includes('/spots')) {
        edited = true
        clock += 1000
        await phone.updateSpot(id, { notes: 'a mitad' })
      }
      return response
    })

    expect(edited).toBe(true)
    expect((await phone.getSpot(id))?.notes).toBe('a mitad')
    expect(await phone.pending()).toBe(1)
  })
})

describe('coordenadas', () => {
  /** Un spot caducado en los dos, que el portatil edita y despues el movil refresca. */
  async function refreshedAfterEdit() {
    const phone = await device()
    const laptop = await device()
    const { id } = await phone.createSpot(sample('Torres'))
    await syncAll(phone, laptop)
    clock += 31 * DAY
    await laptop.updateSpot(id, { notes: 'editada' })
    clock += 1000
    const stale = await phone.getSpot(id)
    expect(await phone.refreshCoordinatesIfStale(stale as Spot, { lat: 1, lng: 2 })).toBe(true)
    return { phone, laptop, id }
  }

  it.each(['antes', 'después'])(
    'un refresco subido %s que una nota no la pisa, y llegan las dos cosas',
    async (when) => {
      const { phone, laptop, id } = await refreshedAfterEdit()

      await (when === 'antes' ? syncAll(phone, laptop) : syncAll(laptop, phone))

      for (const each of [phone, laptop]) {
        expect(await each.getSpot(id)).toMatchObject({ notes: 'editada', lat: 1, lng: 2 })
        expect(await each.listSpotsWithStaleCoords()).toEqual([])
      }
      expect(await contents(laptop)).toEqual(await contents(phone))
    },
  )

  it('si otro dispositivo ya las ha refrescado, no se escriben encima', async () => {
    const { phone, laptop, id } = await refreshedAfterEdit()
    const before = await laptop.getSpot(id)
    await syncAll(phone, laptop)

    expect(await laptop.refreshCoordinatesIfStale(before as Spot, { lat: 8, lng: 8 })).toBe(false)
    expect((await laptop.getSpot(id))?.lat).toBe(1)
  })

  it('al cambiar el spot a otro sitio, unas coordenadas del anterior no valen', async () => {
    const phone = await device()
    const laptop = await device()
    const { id } = await phone.createSpot(sample('Torres'))
    await syncAll(phone, laptop)
    clock += 31 * DAY
    const moved = { googlePlaceId: 'place-batu', lat: 5, lng: 6, coordsFetchedAt: clock }
    await laptop.updateSpot(id, moved)
    clock += 1000
    await phone.refreshCoordinatesIfStale((await phone.getSpot(id)) as Spot, { lat: 1, lng: 2 })

    await syncAll(phone, laptop)

    expect(await phone.getSpot(id)).toMatchObject(moved)
    expect(await laptop.getSpot(id)).toMatchObject(moved)
  })
})

describe('errores y cuentas', () => {
  it('una fila que el servidor no admite no retiene a las demás', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const phone = await device()
    const bad = await phone.createSpot(sample('Mala'))
    await phone.db.spots.update(bad.id, { lat: 200 })
    await phone.createSpots([sample('A', 'a'), sample('B', 'b'), sample('C', 'c')])

    await expect(phone.sync()).rejects.toMatchObject({ kind: 'rejected' })

    const { rows } = await pg.query<{ name: string }>('select name from spots order by name')
    expect(rows.map((row) => row.name)).toEqual(['A', 'B', 'C'])
    expect(await phone.pending()).toBe(1)
    expect(await names(phone)).toContain('Mala')
  })

  it.each([
    ['42703', 400, 'schema'],
    ['PGRST205', 404, 'schema'],
    ['PGRST301', 401, 'session'],
    ['XX000', 500, 'unknown'],
  ])('distingue el error %s', async (code, status, kind) => {
    const phone = await device()
    const failing: typeof fetch = () =>
      Promise.resolve(new Response(JSON.stringify({ code, message: 'x' }), { status }))

    await expect(phone.sync(failing)).rejects.toMatchObject({ kind })
  })

  it('con otra cuenta no mezcla nada hasta que se acepta, y entonces lo suma', async () => {
    const phone = await device()
    await phone.createSpot(sample('De Ana'))
    await phone.sync()

    await expect(phone.syncAs(BERTO)).rejects.toMatchObject({ name: 'OtherAccountError' })
    expect((await pg.query('select 1 from spots where user_id = $1', [BERTO])).rows).toEqual([])

    await phone.adoptAccount(BERTO)
    await phone.syncAs(BERTO)
    expect((await pg.query('select 1 from spots where user_id = $1', [BERTO])).rows).toHaveLength(1)
    expect(await names(phone)).toEqual(['De Ana'])
  })
})

it('la migración da un reloj a los spots que ya estaban en la nube', async () => {
  const old = await createCloud(MIGRATIONS.slice(0, 1))
  try {
    await old.query('insert into auth.users (id) values ($1)', [ANA])
    await old.query(
      `insert into spots (user_id, id, created_at, updated_at, google_place_id, lat, lng,
         coords_fetched_at, place_missing_since, name, category_id, tags, notes, visited, city, country)
       values ($1, gen_random_uuid(), 1, 1, 'a', 0, 0, 5, null, 'A', gen_random_uuid(), '{}', '', false, '', ''),
              ($1, gen_random_uuid(), 1, 1, 'b', 0, 0, 5, 9, 'B', gen_random_uuid(), '{}', '', false, '', '')`,
      [ANA],
    )
    await old.exec(MIGRATIONS.slice(1).join('\n'))

    const { rows } = await old.query('select name, coords_updated_at from spots order by name')
    expect(rows).toEqual([
      { name: 'A', coords_updated_at: 5 },
      { name: 'B', coords_updated_at: 9 },
    ])
  } finally {
    await old.close()
  }
})
