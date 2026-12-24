/** Repositorio de paradas de un viaje. Todavia sin UI. */
import { db } from '../client'
import { NOT_DELETED } from '../constants'
import type { TripStopRow } from '../rows'
import { toTripStop } from '../rows'
import { NotFoundError, newId, nextUpdatedAt, now } from '../support'
import type { TripStop, Uuid } from '../types'

export interface CreateTripStopInput {
  tripId: Uuid
  spotId: Uuid
  dayIndex: number
  /** Por defecto va al final del dia. */
  sortOrder?: number
  /** Hora local `HH:mm`, o `null` si no esta fijada. */
  arrivalTime?: string | null
  notes?: string
}

export interface TripStopChanges {
  dayIndex?: number
  sortOrder?: number
  arrivalTime?: string | null
  notes?: string
}

/** Paradas vivas de un viaje, ordenadas por dia y por posicion dentro del dia. */
export async function listStopsByTrip(tripId: Uuid): Promise<TripStop[]> {
  const rows = await db.tripStops
    .where('[deletedAt+tripId]')
    .equals([NOT_DELETED, tripId])
    .toArray()
  return rows.sort((a, b) => a.dayIndex - b.dayIndex || a.sortOrder - b.sortOrder).map(toTripStop)
}

export async function getTripStop(id: Uuid): Promise<TripStop | undefined> {
  const row = await db.tripStops.get(id)
  if (row === undefined || row.deletedAt !== NOT_DELETED) {
    return undefined
  }
  return toTripStop(row)
}

export async function createTripStop(input: CreateTripStopInput): Promise<TripStop> {
  const timestamp = now()
  const sortOrder =
    input.sortOrder ??
    (await db.tripStops.where('[deletedAt+tripId]').equals([NOT_DELETED, input.tripId]).count())

  const row: TripStopRow = {
    id: newId(),
    tripId: input.tripId,
    spotId: input.spotId,
    dayIndex: input.dayIndex,
    sortOrder,
    arrivalTime: input.arrivalTime ?? null,
    notes: input.notes ?? '',
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: NOT_DELETED,
  }

  await db.tripStops.add(row)
  return toTripStop(row)
}

export async function updateTripStop(id: Uuid, changes: TripStopChanges): Promise<TripStop> {
  return db.transaction('rw', db.tripStops, async () => {
    const current = await db.tripStops.get(id)
    if (current === undefined) {
      throw new NotFoundError('tripStop', id)
    }

    const patch: Partial<TripStopRow> = { updatedAt: nextUpdatedAt(current.updatedAt) }
    if (changes.dayIndex !== undefined) patch.dayIndex = changes.dayIndex
    if (changes.sortOrder !== undefined) patch.sortOrder = changes.sortOrder
    if (changes.arrivalTime !== undefined) patch.arrivalTime = changes.arrivalTime
    if (changes.notes !== undefined) patch.notes = changes.notes

    await db.tripStops.update(id, patch)
    return toTripStop({ ...current, ...patch })
  })
}

export async function softDeleteTripStop(id: Uuid): Promise<void> {
  return db.transaction('rw', db.tripStops, async () => {
    const current = await db.tripStops.get(id)
    if (current === undefined) {
      throw new NotFoundError('tripStop', id)
    }
    const timestamp = nextUpdatedAt(current.updatedAt)
    await db.tripStops.update(id, { deletedAt: timestamp, updatedAt: timestamp })
  })
}

export async function restoreTripStop(id: Uuid): Promise<void> {
  return db.transaction('rw', db.tripStops, async () => {
    const current = await db.tripStops.get(id)
    if (current === undefined) {
      throw new NotFoundError('tripStop', id)
    }
    const timestamp = nextUpdatedAt(current.updatedAt)
    await db.tripStops.update(id, { deletedAt: NOT_DELETED, updatedAt: timestamp })
  })
}
