/**
 * Lectura y fusion de la base completa, para exportar e importar.
 *
 * Aqui no se valida nada: lo que llega a `mergeSnapshot` ya ha pasado por
 * `src/backup`.
 */
import type { Table } from 'dexie'

import { db } from '../client'
import type { CategoryRow, PhotoRow, RowBase, SpotRow, TripRow, TripStopRow } from '../rows'
import { toCategory, toDeletedAt, toFlag, toPhoto, toSpot, toTrip, toTripStop } from '../rows'
import { normalizeTags } from '../support'
import type { Category, Photo, Spot, Syncable, Trip, TripStop, Uuid } from '../types'

/** Toda la base, incluidos los borrados logicos. */
export interface Snapshot {
  spots: Spot[]
  categories: Category[]
  photos: Photo[]
  trips: Trip[]
  tripStops: TripStop[]
}

export interface MergeResult {
  added: number
  updated: number
  /** Registros en los que lo que ya habia era igual o mas reciente. */
  unchanged: number
}

const TABLES = [db.spots, db.categories, db.photos, db.trips, db.tripStops]

/** En una sola transaccion, para que la copia sea de un unico instante. */
export async function readSnapshot(): Promise<Snapshot> {
  return db.transaction('r', TABLES, async () => ({
    spots: (await db.spots.toArray()).map(toSpot),
    categories: (await db.categories.toArray()).map(toCategory),
    photos: (await db.photos.toArray()).map(toPhoto),
    trips: (await db.trips.toArray()).map(toTrip),
    tripStops: (await db.tripStops.toArray()).map(toTripStop),
  }))
}

function toRow<T extends Syncable>(record: T): Omit<T, 'deletedAt'> & { deletedAt: number } {
  return { ...record, deletedAt: toDeletedAt(record.deletedAt) }
}

/**
 * Por cada id gana el `updatedAt` mas alto, y en caso de empate lo que ya
 * habia. Es la misma regla que necesitara la sincronizacion.
 */
async function mergeTable<Row extends RowBase>(
  table: Table<Row, Uuid>,
  incoming: Row[],
  result: MergeResult,
): Promise<void> {
  const current = await table.bulkGet(incoming.map((row) => row.id))

  const winners = incoming.filter((row, index) => {
    const existing = current[index]
    if (existing === undefined) {
      result.added += 1
      return true
    }
    if (row.updatedAt > existing.updatedAt) {
      result.updated += 1
      return true
    }
    result.unchanged += 1
    return false
  })

  await table.bulkPut(winners)
}

/** Todo o nada: si falla cualquier escritura, la base queda como estaba. */
export async function mergeSnapshot(snapshot: Snapshot): Promise<MergeResult> {
  const result: MergeResult = { added: 0, updated: 0, unchanged: 0 }

  await db.transaction('rw', TABLES, async () => {
    await mergeTable(
      db.categories as Table<CategoryRow, Uuid>,
      snapshot.categories.map(toRow),
      result,
    )
    await mergeTable(
      db.spots as Table<SpotRow, Uuid>,
      snapshot.spots.map((spot) => ({
        ...toRow(spot),
        tags: normalizeTags(spot.tags),
        visited: toFlag(spot.visited),
      })),
      result,
    )
    await mergeTable(db.photos as Table<PhotoRow, Uuid>, snapshot.photos.map(toRow), result)
    await mergeTable(db.trips as Table<TripRow, Uuid>, snapshot.trips.map(toRow), result)
    await mergeTable(
      db.tripStops as Table<TripStopRow, Uuid>,
      snapshot.tripStops.map(toRow),
      result,
    )
  })

  return result
}
