/**
 * Forma exacta de los registros tal y como viven en IndexedDB, mas los
 * traductores hacia los tipos de dominio.
 *
 * Dos diferencias con el dominio, ambas impuestas por IndexedDB:
 *
 * - `deletedAt` es un numero: `0` (NOT_DELETED) significa vivo. IndexedDB no
 *   admite `null` como clave, asi que un `null` dejaria el registro fuera del
 *   indice `[deletedAt+updatedAt]`.
 * - `visited` es `0 | 1`. Los booleanos tampoco son claves validas, y
 *   `where('visited').equals(true)` lanzaria un DataError.
 */
import { NOT_DELETED } from './constants'
import type { Category, Photo, Spot, Syncable, Timestamp, Trip, TripStop, Uuid } from './types'

/** Booleano indexable por IndexedDB. */
export type Flag = 0 | 1

export interface RowBase {
  id: Uuid
  createdAt: Timestamp
  updatedAt: Timestamp
  /** `0` = vivo. Cualquier otro valor es el instante del borrado logico. */
  deletedAt: Timestamp
}

export interface SpotRow extends RowBase {
  googlePlaceId: string
  lat: number
  lng: number
  coordsFetchedAt: Timestamp
  placeMissingSince: Timestamp | null
  coordsUpdatedAt: Timestamp
  name: string
  categoryId: Uuid
  tags: string[]
  notes: string
  personalRating: number | null
  visited: Flag
  city: string
  country: string
}

export interface CategoryRow extends RowBase {
  label: string
  color: string
  icon: string
  sortOrder: number
}

export interface PhotoRow extends RowBase {
  spotId: Uuid
  blob: Blob
  caption: string
}

export interface TripRow extends RowBase {
  title: string
  startDate: Timestamp | null
  endDate: Timestamp | null
  notes: string
}

export interface TripStopRow extends RowBase {
  tripId: Uuid
  spotId: Uuid
  dayIndex: number
  sortOrder: number
  arrivalTime: string | null
  notes: string
}

export function toFlag(value: boolean): Flag {
  return value ? 1 : 0
}

export function fromFlag(value: Flag): boolean {
  return value === 1
}

/** Traduce el centinela de disco al `null` del dominio. */
export function fromDeletedAt(value: Timestamp): Timestamp | null {
  return value === NOT_DELETED ? null : value
}

/** Inversa de `fromDeletedAt`. */
export function toDeletedAt(value: Timestamp | null): Timestamp {
  return value ?? NOT_DELETED
}

/** Inversa de `toCategory`, `toTrip` y compania, que solo difieren en `deletedAt`. */
export function fromBase<T extends Syncable>(
  record: T,
): Omit<T, 'deletedAt'> & { deletedAt: Timestamp } {
  return { ...record, deletedAt: toDeletedAt(record.deletedAt) }
}

/** Inversa de `toSpot`. */
export function fromSpot(spot: Spot): SpotRow {
  return { ...fromBase(spot), visited: toFlag(spot.visited) }
}

export function toSpot(row: SpotRow): Spot {
  return {
    id: row.id,
    googlePlaceId: row.googlePlaceId,
    lat: row.lat,
    lng: row.lng,
    coordsFetchedAt: row.coordsFetchedAt,
    placeMissingSince: row.placeMissingSince,
    coordsUpdatedAt: row.coordsUpdatedAt,
    name: row.name,
    categoryId: row.categoryId,
    tags: [...row.tags],
    notes: row.notes,
    personalRating: row.personalRating,
    visited: fromFlag(row.visited),
    city: row.city,
    country: row.country,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: fromDeletedAt(row.deletedAt),
  }
}

export function toCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    label: row.label,
    color: row.color,
    icon: row.icon,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: fromDeletedAt(row.deletedAt),
  }
}

export function toPhoto(row: PhotoRow): Photo {
  return {
    id: row.id,
    spotId: row.spotId,
    blob: row.blob,
    caption: row.caption,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: fromDeletedAt(row.deletedAt),
  }
}

export function toTrip(row: TripRow): Trip {
  return {
    id: row.id,
    title: row.title,
    startDate: row.startDate,
    endDate: row.endDate,
    notes: row.notes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: fromDeletedAt(row.deletedAt),
  }
}

export function toTripStop(row: TripStopRow): TripStop {
  return {
    id: row.id,
    tripId: row.tripId,
    spotId: row.spotId,
    dayIndex: row.dayIndex,
    sortOrder: row.sortOrder,
    arrivalTime: row.arrivalTime,
    notes: row.notes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: fromDeletedAt(row.deletedAt),
  }
}
