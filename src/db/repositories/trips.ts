/** Repositorio de viajes. Todavia sin UI. */
import Dexie from 'dexie'

import { db } from '../client'
import { NOT_DELETED } from '../constants'
import type { TripRow } from '../rows'
import { toTrip } from '../rows'
import { NotFoundError, newId, nextUpdatedAt, now } from '../support'
import type { Timestamp, Trip, Uuid } from '../types'

export interface CreateTripInput {
  title: string
  startDate?: Timestamp | null
  endDate?: Timestamp | null
  notes?: string
}

export interface TripChanges {
  title?: string
  startDate?: Timestamp | null
  endDate?: Timestamp | null
  notes?: string
}

/** Viajes vivos, mas recientes primero. */
export async function listTrips(): Promise<Trip[]> {
  const rows = await db.trips
    .where('[deletedAt+updatedAt]')
    .between([NOT_DELETED, Dexie.minKey], [NOT_DELETED, Dexie.maxKey])
    .toArray()
  return rows.sort((a, b) => b.updatedAt - a.updatedAt).map(toTrip)
}

export async function getTrip(id: Uuid): Promise<Trip | undefined> {
  const row = await db.trips.get(id)
  if (row === undefined || row.deletedAt !== NOT_DELETED) {
    return undefined
  }
  return toTrip(row)
}

export async function createTrip(input: CreateTripInput): Promise<Trip> {
  const timestamp = now()
  const row: TripRow = {
    id: newId(),
    title: input.title,
    startDate: input.startDate ?? null,
    endDate: input.endDate ?? null,
    notes: input.notes ?? '',
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: NOT_DELETED,
  }

  await db.trips.add(row)
  return toTrip(row)
}

export async function updateTrip(id: Uuid, changes: TripChanges): Promise<Trip> {
  return db.transaction('rw', db.trips, async () => {
    const current = await db.trips.get(id)
    if (current === undefined) {
      throw new NotFoundError('trip', id)
    }

    const patch: Partial<TripRow> = { updatedAt: nextUpdatedAt(current.updatedAt) }
    if (changes.title !== undefined) patch.title = changes.title
    if (changes.startDate !== undefined) patch.startDate = changes.startDate
    if (changes.endDate !== undefined) patch.endDate = changes.endDate
    if (changes.notes !== undefined) patch.notes = changes.notes

    await db.trips.update(id, patch)
    return toTrip({ ...current, ...patch })
  })
}

export async function softDeleteTrip(id: Uuid): Promise<void> {
  return db.transaction('rw', db.trips, async () => {
    const current = await db.trips.get(id)
    if (current === undefined) {
      throw new NotFoundError('trip', id)
    }
    const timestamp = nextUpdatedAt(current.updatedAt)
    await db.trips.update(id, { deletedAt: timestamp, updatedAt: timestamp })
  })
}

export async function restoreTrip(id: Uuid): Promise<void> {
  return db.transaction('rw', db.trips, async () => {
    const current = await db.trips.get(id)
    if (current === undefined) {
      throw new NotFoundError('trip', id)
    }
    const timestamp = nextUpdatedAt(current.updatedAt)
    await db.trips.update(id, { deletedAt: NOT_DELETED, updatedAt: timestamp })
  })
}
