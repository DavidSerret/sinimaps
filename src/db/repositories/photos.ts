/**
 * Repositorio de fotos.
 *
 * Solo fotos propias del usuario, guardadas como `Blob`. Las fotos de Google
 * Places NUNCA se persisten: se piden en vivo a Place Details al renderizar.
 */
import Dexie from 'dexie'

import { db } from '../client'
import { NOT_DELETED } from '../constants'
import type { PhotoRow } from '../rows'
import { toPhoto } from '../rows'
import { NotFoundError, newId, nextUpdatedAt, now } from '../support'
import type { Photo, Uuid } from '../types'

export interface CreatePhotoInput {
  spotId: Uuid
  blob: Blob
  caption?: string
}

export interface PhotoChanges {
  caption?: string
}

/** Fotos vivas de un spot, de la mas antigua a la mas reciente. */
export async function listPhotosBySpot(spotId: Uuid): Promise<Photo[]> {
  const rows = await db.photos.where('[deletedAt+spotId]').equals([NOT_DELETED, spotId]).toArray()
  return rows.sort((a, b) => a.createdAt - b.createdAt).map(toPhoto)
}

/** Todas las fotos vivas. */
export async function listPhotos(): Promise<Photo[]> {
  const rows = await db.photos
    .where('[deletedAt+spotId]')
    .between([NOT_DELETED, Dexie.minKey], [NOT_DELETED, Dexie.maxKey])
    .toArray()
  return rows.sort((a, b) => a.createdAt - b.createdAt).map(toPhoto)
}

export async function getPhoto(id: Uuid): Promise<Photo | undefined> {
  const row = await db.photos.get(id)
  if (row === undefined || row.deletedAt !== NOT_DELETED) {
    return undefined
  }
  return toPhoto(row)
}

export async function createPhoto(input: CreatePhotoInput): Promise<Photo> {
  const timestamp = now()
  const row: PhotoRow = {
    id: newId(),
    spotId: input.spotId,
    blob: input.blob,
    caption: input.caption ?? '',
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: NOT_DELETED,
  }

  await db.photos.add(row)
  return toPhoto(row)
}

export async function updatePhoto(id: Uuid, changes: PhotoChanges): Promise<Photo> {
  return db.transaction('rw', db.photos, async () => {
    const current = await db.photos.get(id)
    if (current === undefined) {
      throw new NotFoundError('photo', id)
    }

    const patch: Partial<PhotoRow> = { updatedAt: nextUpdatedAt(current.updatedAt) }
    if (changes.caption !== undefined) patch.caption = changes.caption

    await db.photos.update(id, patch)
    return toPhoto({ ...current, ...patch })
  })
}

export async function softDeletePhoto(id: Uuid): Promise<void> {
  return db.transaction('rw', db.photos, async () => {
    const current = await db.photos.get(id)
    if (current === undefined) {
      throw new NotFoundError('photo', id)
    }
    const timestamp = nextUpdatedAt(current.updatedAt)
    await db.photos.update(id, { deletedAt: timestamp, updatedAt: timestamp })
  })
}

export async function restorePhoto(id: Uuid): Promise<void> {
  return db.transaction('rw', db.photos, async () => {
    const current = await db.photos.get(id)
    if (current === undefined) {
      throw new NotFoundError('photo', id)
    }
    const timestamp = nextUpdatedAt(current.updatedAt)
    await db.photos.update(id, { deletedAt: NOT_DELETED, updatedAt: timestamp })
  })
}
