/**
 * Forma de los registros en Postgres y su traduccion a los tipos de dominio.
 *
 * Es la segunda frontera del modelo. La primera, `rows.ts`, separa el dominio de
 * IndexedDB:
 *
 *   IndexedDB (0, 0 | 1)  <- rows.ts ->  dominio (null, boolean)  <- aqui ->  Postgres
 *
 * El dominio ya usa `null` y `boolean`, que es lo natural en Postgres, asi que
 * aqui solo cambian los nombres. Lo que se suba tiene que salir del dominio y
 * nunca de una fila de disco: un `deletedAt: 0` seria un borrado en 1970, y
 * Postgres lo rechaza.
 *
 * Las columnas se enumeran una a una a proposito. Un campo nuevo no llega a la
 * nube hasta que alguien lo escribe aqui, despues de contrastarlo con la
 * restriccion legal de DECISIONS.md. No estan `user_id`, que lo anade quien sube, ni
 * `server_seq`, que lo pone el servidor.
 */
import type { Category, Photo, Spot, Trip, TripStop } from './types'

/** La imagen no viaja en la tabla; solo su tipo. */
export type PhotoRecord = Omit<Photo, 'blob'> & { mimeType: string }

const SYNCABLE = {
  id: 'id',
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  deletedAt: 'deleted_at',
} as const

export const SPOT_COLUMNS = {
  ...SYNCABLE,
  googlePlaceId: 'google_place_id',
  lat: 'lat',
  lng: 'lng',
  coordsFetchedAt: 'coords_fetched_at',
  placeMissingSince: 'place_missing_since',
  coordsUpdatedAt: 'coords_updated_at',
  name: 'name',
  categoryId: 'category_id',
  tags: 'tags',
  notes: 'notes',
  personalRating: 'personal_rating',
  visited: 'visited',
  city: 'city',
  country: 'country',
} as const satisfies Record<keyof Spot, string>

export const CATEGORY_COLUMNS = {
  ...SYNCABLE,
  label: 'label',
  color: 'color',
  icon: 'icon',
  sortOrder: 'sort_order',
} as const satisfies Record<keyof Category, string>

export const PHOTO_COLUMNS = {
  ...SYNCABLE,
  spotId: 'spot_id',
  caption: 'caption',
  mimeType: 'mime_type',
} as const satisfies Record<keyof PhotoRecord, string>

export const TRIP_COLUMNS = {
  ...SYNCABLE,
  title: 'title',
  startDate: 'start_date',
  endDate: 'end_date',
  notes: 'notes',
} as const satisfies Record<keyof Trip, string>

export const TRIP_STOP_COLUMNS = {
  ...SYNCABLE,
  tripId: 'trip_id',
  spotId: 'spot_id',
  dayIndex: 'day_index',
  sortOrder: 'sort_order',
  arrivalTime: 'arrival_time',
  notes: 'notes',
} as const satisfies Record<keyof TripStop, string>

/** El registro `T` con los nombres de columna de `C`. */
export type RemoteRow<T, C extends Record<keyof T, string>> = { [K in keyof T as C[K]]: T[K] }

/** Solo pasan los campos de `columns`; cualquier otro se queda fuera. */
export function toRemote<T extends object, C extends Record<keyof T, string>>(
  columns: C,
  record: T,
): RemoteRow<T, C> {
  const fields = Object.entries(columns) as [keyof T, string][]
  return Object.fromEntries(fields.map(([field, column]) => [column, record[field]])) as RemoteRow<
    T,
    C
  >
}

/** Inversa de `toRemote`. Descarta `user_id` y lo que no este en `columns`. */
export function fromRemote<T extends object, C extends Record<keyof T, string>>(
  columns: C,
  row: RemoteRow<T, C>,
): T {
  const values = row as Record<string, unknown>
  return Object.fromEntries(
    Object.entries<string>(columns).map(([field, column]) => [field, values[column]]),
  ) as T
}

export function toPhotoRecord({ blob, ...photo }: Photo): PhotoRecord {
  return { ...photo, mimeType: blob.type }
}
