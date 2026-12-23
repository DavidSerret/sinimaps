import Dexie from 'dexie'
import { beforeEach, describe, expect, it } from 'vitest'

import { db } from './client'
import { COORDS_MAX_AGE_MS, NOT_DELETED } from './constants'
import {
  createPhoto,
  createSpot,
  getSpot,
  getSpotIncludingDeleted,
  listCategories,
  listPhotosBySpot,
  listSpots,
  refreshCoordinatesIfStale,
  softDeleteCategory,
  softDeletePhoto,
  softDeleteSpot,
  updateSpot,
} from './repositories'
import {
  CATEGORY_ID_ATRACCION,
  CATEGORY_ID_BAR,
  CATEGORY_ID_CAFE,
  CATEGORY_ID_COMPRAS,
  CATEGORY_ID_HOTEL,
  CATEGORY_ID_NATURALEZA,
  CATEGORY_ID_OTRO,
  CATEGORY_ID_RESTAURANTE,
  CATEGORY_ID_TRANSPORTE,
} from './seed'
import type { Spot } from './types'

/** Evita los `!` con `noUncheckedIndexedAccess` activado. */
function first<T>(items: readonly T[]): T {
  const [head] = items
  if (head === undefined) {
    throw new Error('Se esperaba al menos un elemento')
  }
  return head
}

async function createSampleSpot(overrides: { name?: string } = {}): Promise<Spot> {
  return createSpot({
    googlePlaceId: 'ChIJ_test_petronas',
    lat: 3.1578,
    lng: 101.7117,
    name: overrides.name ?? 'Torres Petronas',
    categoryId: CATEGORY_ID_OTRO,
    tags: ['imprescindible', 'vistas'],
    notes: 'Subir al puente al atardecer',
    city: 'Kuala Lumpur',
    country: 'Malasia',
  })
}

beforeEach(async () => {
  // Base limpia por test: borrarla y reabrirla vuelve a disparar `populate`.
  await db.delete()
  await db.open()
})

describe('ciclo de vida de un spot', () => {
  it('crea, lee, lista, edita y borra logicamente', async () => {
    const created = await createSampleSpot()

    expect(created.id).toMatch(/^[0-9a-f-]{36}$/u)
    expect(created.deletedAt).toBeNull()
    expect(created.visited).toBe(false)
    expect(created.personalRating).toBeNull()
    expect(created.tags).toEqual(['imprescindible', 'vistas'])

    const fetched = await getSpot(created.id)
    expect(fetched?.name).toBe('Torres Petronas')

    expect(await listSpots()).toHaveLength(1)

    const edited = await updateSpot(created.id, { visited: true, personalRating: 5 })
    expect(edited.visited).toBe(true)
    expect(edited.personalRating).toBe(5)

    await softDeleteSpot(created.id)
    expect(await listSpots()).toHaveLength(0)
  })

  it('filtra por categoria, visited, tags y texto libre', async () => {
    const visitado = await createSampleSpot({ name: 'Mercado Central' })
    await updateSpot(visitado.id, { visited: true })
    await createSampleSpot({ name: 'Batu Caves' })

    expect(await listSpots({ visited: true })).toHaveLength(1)
    expect(await listSpots({ visited: false })).toHaveLength(1)
    expect(await listSpots({ categoryIds: [CATEGORY_ID_OTRO] })).toHaveLength(2)
    expect(await listSpots({ categoryIds: ['inexistente'] })).toHaveLength(0)
    expect(await listSpots({ tags: ['vistas'] })).toHaveLength(2)
    expect(await listSpots({ tags: ['vistas', 'inexistente'] })).toHaveLength(0)

    // La busqueda ignora mayusculas y acentos.
    const encontrados = await listSpots({ search: 'BATU' })
    expect(encontrados.map((spot) => spot.name)).toEqual(['Batu Caves'])
  })
})

describe('borrado logico', () => {
  it('excluye el spot de las listas pero conserva el registro en la tabla', async () => {
    const created = await createSampleSpot()
    await softDeleteSpot(created.id)

    // No aparece en las consultas normales.
    expect(await listSpots()).toHaveLength(0)
    expect(await getSpot(created.id)).toBeUndefined()

    // Pero sigue fisicamente en la tabla, con su marca de borrado.
    expect(await db.spots.count()).toBe(1)

    const stored = await db.spots.get(created.id)
    expect(stored).toBeDefined()
    expect(stored?.deletedAt).toBeGreaterThan(NOT_DELETED)

    const includingDeleted = await getSpotIncludingDeleted(created.id)
    expect(includingDeleted?.deletedAt).not.toBeNull()

    // Y se puede recuperar pidiendolo explicitamente.
    expect(await listSpots({ includeDeleted: true })).toHaveLength(1)
  })
})

describe('updatedAt', () => {
  it('avanza al editar, y createdAt no cambia', async () => {
    const created = await createSampleSpot()

    const edited = await updateSpot(created.id, { notes: 'Mejor entre semana' })

    expect(edited.updatedAt).toBeGreaterThan(created.updatedAt)
    expect(edited.createdAt).toBe(created.createdAt)

    // Lo escrito en disco coincide con lo devuelto.
    const stored = await db.spots.get(created.id)
    expect(stored?.updatedAt).toBe(edited.updatedAt)
  })

  it('avanza tambien en ediciones consecutivas dentro del mismo milisegundo', async () => {
    const created = await createSampleSpot()

    const primera = await updateSpot(created.id, { notes: 'una' })
    const segunda = await updateSpot(created.id, { notes: 'dos' })

    expect(segunda.updatedAt).toBeGreaterThan(primera.updatedAt)
  })
})

describe('semilla de categorias', () => {
  it('siembra las nueve categorias por defecto', async () => {
    const categories = await listCategories()

    expect(categories).toHaveLength(9)
    expect(categories.map((category) => category.label)).toEqual([
      'Restaurante',
      'Cafe',
      'Bar',
      'Hotel',
      'Atraccion',
      'Naturaleza',
      'Compras',
      'Transporte',
      'Otro',
    ])
    expect(first(categories).icon).toBe('Utensils')
  })

  it('usa los ids constantes, iguales en toda instalacion', async () => {
    // Si estos ids se generasen al azar, dos dispositivos tendrian categorias
    // distintas para la misma etiqueta y la sincronizacion futura las
    // duplicaria. Cada `beforeEach` recrea la base, asi que este test
    // comprueba el resultado real de `populate`, no un valor cacheado.
    const categories = await listCategories()

    expect(categories.map((category) => category.id)).toEqual([
      CATEGORY_ID_RESTAURANTE,
      CATEGORY_ID_CAFE,
      CATEGORY_ID_BAR,
      CATEGORY_ID_HOTEL,
      CATEGORY_ID_ATRACCION,
      CATEGORY_ID_NATURALEZA,
      CATEGORY_ID_COMPRAS,
      CATEGORY_ID_TRANSPORTE,
      CATEGORY_ID_OTRO,
    ])

    // Y siguen siendo UUID v4 con su nibble de version y su variante.
    for (const category of categories) {
      expect(category.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u,
      )
    }
  })

  it('no se vuelve a aplicar al reabrir la base', async () => {
    const initial = await listCategories()
    expect(initial).toHaveLength(9)

    // El usuario borra una categoria...
    await softDeleteCategory(first(initial).id)
    expect(await listCategories()).toHaveLength(8)

    // ...y al reabrir la base su cambio sigue en pie: `populate` no se repite.
    db.close()
    await db.open()

    expect(await listCategories()).toHaveLength(8)
    expect(await db.categories.count()).toBe(9)
  })
})

describe('fotos', () => {
  /**
   * OJO con el alcance de estos tests: `fake-indexeddb` no clona `Blob`. Al
   * recuperarlo devuelve un objeto vacio `{}`, perdiendo el contenido binario.
   * Es una limitacion del entorno de test, no de la app: los navegadores
   * guardan Blobs en IndexedDB sin problema. Por eso aqui se verifica el
   * registro y su ciclo de vida, pero NO el contenido del Blob, que habra que
   * comprobar a mano en el navegador.
   */
  it('asocia la foto a su spot y la excluye al borrarla logicamente', async () => {
    const spot = await createSampleSpot()
    const blob = new Blob(['contenido-de-prueba'], { type: 'text/plain' })

    const created = await createPhoto({ spotId: spot.id, blob, caption: 'Desde el puente' })

    const photos = await listPhotosBySpot(spot.id)
    expect(photos).toHaveLength(1)
    expect(first(photos).caption).toBe('Desde el puente')
    expect(first(photos).spotId).toBe(spot.id)

    await softDeletePhoto(created.id)

    expect(await listPhotosBySpot(spot.id)).toHaveLength(0)
    expect(await db.photos.count()).toBe(1)
  })
})

describe('refresco de coordenadas caducadas', () => {
  it('no escribe si las coordenadas siguen vigentes', async () => {
    const created = await createSampleSpot()

    const refreshed = await refreshCoordinatesIfStale(created, { lat: 1, lng: 2 })

    expect(refreshed).toBe(false)

    const stored = await getSpot(created.id)
    expect(stored?.lat).toBe(created.lat)
    expect(stored?.lng).toBe(created.lng)
    expect(stored?.coordsFetchedAt).toBe(created.coordsFetchedAt)
  })

  it('reescribe lat, lng y coordsFetchedAt pasados los 30 dias', async () => {
    const created = await createSampleSpot()

    // Envejece las coordenadas justo por encima del umbral.
    const stale = Date.now() - COORDS_MAX_AGE_MS - 1000
    await updateSpot(created.id, { coordsFetchedAt: stale })
    const aged = await getSpot(created.id)
    expect(aged).toBeDefined()

    const before = Date.now()
    const refreshed = await refreshCoordinatesIfStale(aged as Spot, { lat: 3.2, lng: 101.9 })

    expect(refreshed).toBe(true)

    const stored = await getSpot(created.id)
    expect(stored?.lat).toBe(3.2)
    expect(stored?.lng).toBe(101.9)
    expect(stored?.coordsFetchedAt).toBeGreaterThanOrEqual(before)
  })

  it('el umbral son exactamente 30 dias', async () => {
    const created = await createSampleSpot()

    // Un pelo por debajo del umbral: todavia vigente.
    const almost = Date.now() - COORDS_MAX_AGE_MS + 60_000
    await updateSpot(created.id, { coordsFetchedAt: almost })
    const aged = await getSpot(created.id)

    expect(await refreshCoordinatesIfStale(aged as Spot, { lat: 9, lng: 9 })).toBe(false)
  })
})

describe('migraciones', () => {
  it('una base de la version 1 conserva sus spots y gana placeMissingSince', async () => {
    const created = await createSampleSpot()
    const row = await db.spots.get(created.id)
    const { placeMissingSince: _added, ...oldRow } = row ?? { placeMissingSince: null }
    await db.delete()

    // La base tal y como la dejaba la version anterior.
    const old = new Dexie(db.name)
    old.version(1).stores({
      spots: 'id, coordsFetchedAt, [deletedAt+updatedAt]',
      categories: 'id, sortOrder',
      photos: 'id',
      trips: 'id',
      tripStops: 'id',
    })
    await old.table('spots').add(oldRow)
    old.close()

    await db.open()

    expect(await db.spots.get(created.id)).toEqual({ ...oldRow, placeMissingSince: null })
  })
})
