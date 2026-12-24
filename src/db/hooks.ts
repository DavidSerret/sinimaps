/**
 * Hooks de lectura reactiva para React.
 *
 * Envuelven los repositorios con `useLiveQuery`, de modo que las vistas se
 * re-renderizan solas cuando cambia IndexedDB. Los componentes consumen estos
 * hooks; no importan Dexie ni el cliente directamente.
 *
 * Todos devuelven `undefined` en el primer render, mientras la consulta esta
 * en vuelo. Conviene distinguir ese `undefined` de "no hay resultados".
 */
import { useLiveQuery } from 'dexie-react-hooks'

import { countPending } from './repositories/sync'
import { listCategories } from './repositories/categories'
import { listPhotosBySpot } from './repositories/photos'
import type { SpotFilters } from './repositories/spots'
import { getSpot, listSpots } from './repositories/spots'
import { getTrip, listTrips } from './repositories/trips'
import { listStopsByTrip } from './repositories/tripStops'
import type { Category, Photo, Spot, Trip, TripStop, Uuid } from './types'

/**
 * `filters` suele ser un objeto nuevo en cada render, asi que no sirve como
 * dependencia por identidad. Se serializa para comparar por valor.
 */
function filtersKey(filters: SpotFilters): string {
  return JSON.stringify({
    categoryIds: filters.categoryIds ?? null,
    tags: filters.tags ?? null,
    visited: filters.visited ?? null,
    search: filters.search ?? null,
    includeDeleted: filters.includeDeleted ?? false,
  })
}

export function useSpots(filters: SpotFilters = {}): Spot[] | undefined {
  return useLiveQuery(() => listSpots(filters), [filtersKey(filters)])
}

export function useSpot(id: Uuid | undefined): Spot | undefined {
  return useLiveQuery(async () => (id === undefined ? undefined : getSpot(id)), [id])
}

export function useCategories(includeDeleted = false): Category[] | undefined {
  return useLiveQuery(() => listCategories(includeDeleted), [includeDeleted])
}

export function usePhotosBySpot(spotId: Uuid | undefined): Photo[] | undefined {
  return useLiveQuery(async () => (spotId === undefined ? [] : listPhotosBySpot(spotId)), [spotId])
}

export function useTrips(): Trip[] | undefined {
  return useLiveQuery(() => listTrips(), [])
}

export function useTrip(id: Uuid | undefined): Trip | undefined {
  return useLiveQuery(async () => (id === undefined ? undefined : getTrip(id)), [id])
}

export function useTripStops(tripId: Uuid | undefined): TripStop[] | undefined {
  return useLiveQuery(async () => (tripId === undefined ? [] : listStopsByTrip(tripId)), [tripId])
}

const NOTHING_PENDING = { count: 0 }

/** Cambios sin subir. Solo se consulta con `enabled`: sin sesion no hay adonde. */
export function usePendingChanges(enabled: boolean): { count: number } {
  return useLiveQuery(
    () => (enabled ? countPending() : NOTHING_PENDING),
    [enabled],
    NOTHING_PENDING,
  )
}
