import { beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '../db/client'
import { COORDS_MAX_AGE_MS } from '../db/constants'
import {
  createSpot,
  getSpot,
  getSpotIncludingDeleted,
  softDeleteSpot,
} from '../db/repositories/spots'
import { CATEGORY_ID_CAFE } from '../db/seed'
import { PlacesError, fetchPlaceLocation } from './client'
import type { FetchLocation } from './coordsSweep'
import { sweepStaleCoords } from './coordsSweep'

const STALE = Date.now() - COORDS_MAX_AGE_MS - 60_000
const FRESH = Date.now() - COORDS_MAX_AGE_MS + 60_000
const NEW_COORDS = { lat: 9, lng: 99 }

async function seed(googlePlaceId: string, coordsFetchedAt: number) {
  return createSpot({
    googlePlaceId,
    lat: 1,
    lng: 2,
    coordsFetchedAt,
    name: googlePlaceId,
    categoryId: CATEGORY_ID_CAFE,
    notes: 'Mis notas',
  })
}

function mockFetch() {
  return vi.fn<FetchLocation>().mockResolvedValue(NEW_COORDS)
}

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('barrido de coordenadas caducadas', () => {
  it('solo pide y reescribe los caducados', async () => {
    const stale = await seed('caducado', STALE)
    const fresh = await seed('vigente', FRESH)
    const fetchLocation = mockFetch()

    const result = await sweepStaleCoords(fetchLocation, { pauseMs: 0 })

    expect(fetchLocation.mock.calls).toEqual([['caducado']])
    expect(result).toEqual({ refreshed: 1, missing: 0, failed: 0 })
    expect(await getSpot(fresh.id)).toEqual(fresh)

    const stored = await getSpot(stale.id)
    expect(stored).toMatchObject(NEW_COORDS)
    expect(stored?.coordsFetchedAt).toBeGreaterThan(FRESH)
    // Un refresco automatico no puede ganarle a una edicion mia al importar.
    expect(stored?.updatedAt).toBe(stale.updatedAt)
  })

  it('incluye los borrados: sus coordenadas siguen en disco', async () => {
    const spot = await seed('borrado', STALE)
    await softDeleteSpot(spot.id)

    await sweepStaleCoords(mockFetch(), { pauseMs: 0 })

    const stored = await getSpotIncludingDeleted(spot.id)
    expect(stored).toMatchObject(NEW_COORDS)
    expect(stored?.deletedAt).not.toBeNull()
  })

  it('va de uno en uno y con pausa', async () => {
    await seed('a', STALE)
    await seed('b', STALE)
    await seed('c', STALE)
    let active = 0
    let maxActive = 0
    const starts: number[] = []

    await sweepStaleCoords(
      async () => {
        starts.push(performance.now())
        active += 1
        maxActive = Math.max(maxActive, active)
        await new Promise((resolve) => setTimeout(resolve, 5))
        active -= 1
        return NEW_COORDS
      },
      { pauseMs: 40 },
    )

    expect(starts).toHaveLength(3)
    expect(maxActive).toBe(1)
    expect((starts[2] ?? 0) - (starts[0] ?? 0)).toBeGreaterThanOrEqual(75)
  })

  it('marca el sitio que ya no existe, conserva mis notas y no vuelve a pedirlo', async () => {
    const spot = await seed('cerrado', STALE)
    const fetchLocation = mockFetch().mockRejectedValue(new PlacesError('notFound', 'No existe'))

    await sweepStaleCoords(fetchLocation, { pauseMs: 0 })
    await sweepStaleCoords(fetchLocation, { pauseMs: 0 })

    expect(fetchLocation).toHaveBeenCalledTimes(1)
    const stored = await getSpot(spot.id)
    expect(stored?.placeMissingSince).not.toBeNull()
    expect(stored).toMatchObject({ notes: 'Mis notas', lat: 1, lng: 2 })
  })

  it('se detiene sin marcar nada si falla la conexión', async () => {
    const first = await seed('a', STALE)
    await seed('b', STALE)
    const fetchLocation = mockFetch().mockRejectedValue(new PlacesError('network', 'Sin red'))

    await sweepStaleCoords(fetchLocation, { pauseMs: 0 })

    expect(fetchLocation).toHaveBeenCalledTimes(1)
    expect((await getSpot(first.id))?.placeMissingSince).toBeNull()
  })

  it('no pide nada si se cancela antes de empezar', async () => {
    await seed('a', STALE)
    const fetchLocation = mockFetch()

    await sweepStaleCoords(fetchLocation, { signal: AbortSignal.abort(), pauseMs: 0 })

    expect(fetchLocation).not.toHaveBeenCalled()
  })
})

describe('petición de coordenadas', () => {
  function fakePlaces(fetchFields: (request: { fields: string[] }) => Promise<unknown>) {
    class Place {
      fetchFields = fetchFields
    }
    return { Place } as unknown as google.maps.PlacesLibrary
  }

  it('pide solo id y location, el tramo más barato', async () => {
    const fetchFields = vi.fn((_request: { fields: string[] }) =>
      Promise.resolve({ place: { id: 'p', location: { lat: () => 9, lng: () => 99 } } }),
    )

    expect(await fetchPlaceLocation(fakePlaces(fetchFields), 'p')).toEqual(NEW_COORDS)
    expect(fetchFields.mock.calls).toEqual([[{ fields: ['id', 'location'] }]])
  })

  it.each([
    ['NOT_FOUND: Place not found', 'notFound'],
    ['The provided Place ID is no longer valid.', 'notFound'],
    ['INTERNAL: algo raro', 'unknown'],
  ])('clasifica "%s" como %s', async (message, kind) => {
    const places = fakePlaces(() => Promise.reject(new Error(message)))

    await expect(fetchPlaceLocation(places, 'p')).rejects.toMatchObject({ kind })
  })
})
