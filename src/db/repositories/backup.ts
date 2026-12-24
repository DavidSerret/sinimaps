/**
 * Lectura y fusion de la base completa, para exportar e importar.
 *
 * Aqui no se valida nada: lo que llega a `mergeSnapshot` ya ha pasado por
 * `src/backup`.
 */
import type { Table } from 'dexie'

import { db } from '../client'
import type { Tie } from '../merge'
import { mergeRow, mergeSpotRow } from '../merge'
import type { CategoryRow, PhotoRow, RowBase, SpotRow, TripRow, TripStopRow } from '../rows'
import { fromBase, fromSpot, toCategory, toPhoto, toSpot, toTrip, toTripStop } from '../rows'
import { normalizeTags } from '../support'
import type { Category, Photo, Spot, Trip, TripStop, Uuid } from '../types'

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

/**
 * Por cada id gana el `updatedAt` mas alto, y en caso de empate lo que ya
 * habia. Las coordenadas de un spot se deciden aparte, con su propio reloj.
 */
async function mergeTable<Row extends RowBase>(
  table: Table<Row, Uuid>,
  incoming: Row[],
  result: MergeResult,
  merge: (local: Row, incoming: Row, tie: Tie) => Row = mergeRow,
): Promise<void> {
  const current = await table.bulkGet(incoming.map((row) => row.id))

  const winners = incoming.flatMap((row, index) => {
    const existing = current[index]
    if (existing === undefined) {
      result.added += 1
      return row
    }
    const merged = merge(existing, row, 'local')
    // Los relojes solo avanzan si algo ha ganado.
    if (JSON.stringify(merged) === JSON.stringify(existing)) {
      result.unchanged += 1
      return []
    }
    result.updated += 1
    return merged
  })

  await table.bulkPut(winners)
}

/** Todo o nada: si falla cualquier escritura, la base queda como estaba. */
export async function mergeSnapshot(snapshot: Snapshot): Promise<MergeResult> {
  const result: MergeResult = { added: 0, updated: 0, unchanged: 0 }

  await db.transaction('rw', TABLES, async () => {
    await mergeTable(
      db.categories as Table<CategoryRow, Uuid>,
      snapshot.categories.map(fromBase),
      result,
    )
    await mergeTable(
      db.spots as Table<SpotRow, Uuid>,
      snapshot.spots.map((spot) => ({ ...fromSpot(spot), tags: normalizeTags(spot.tags) })),
      result,
      mergeSpotRow,
    )
    await mergeTable(db.photos as Table<PhotoRow, Uuid>, snapshot.photos.map(fromBase), result)
    await mergeTable(db.trips as Table<TripRow, Uuid>, snapshot.trips.map(fromBase), result)
    await mergeTable(
      db.tripStops as Table<TripStopRow, Uuid>,
      snapshot.tripStops.map(fromBase),
      result,
    )
  })

  return result
}
