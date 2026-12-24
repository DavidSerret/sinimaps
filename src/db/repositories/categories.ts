/** Repositorio de categorias. La semilla inicial vive en `src/db/seed.ts`. */
import Dexie from 'dexie'

import { db } from '../client'
import { NOT_DELETED } from '../constants'
import type { CategoryRow } from '../rows'
import { toCategory } from '../rows'
import { NotFoundError, newId, nextUpdatedAt, now } from '../support'
import type { Category, Uuid } from '../types'

export interface CreateCategoryInput {
  label: string
  color: string
  /** Nombre de icono de lucide-react, por ejemplo `Utensils`. */
  icon: string
  /** Por defecto va al final de la lista. */
  sortOrder?: number
}

export interface CategoryChanges {
  label?: string
  color?: string
  icon?: string
  sortOrder?: number
}

/** Lista categorias por `sortOrder`. Excluye las borradas salvo que se pida. */
export async function listCategories(includeDeleted = false): Promise<Category[]> {
  const rows = includeDeleted
    ? await db.categories.toArray()
    : await db.categories
        .where('[deletedAt+sortOrder]')
        .between([NOT_DELETED, Dexie.minKey], [NOT_DELETED, Dexie.maxKey])
        .toArray()

  return rows.sort((a, b) => a.sortOrder - b.sortOrder).map(toCategory)
}

export async function getCategory(id: Uuid): Promise<Category | undefined> {
  const row = await db.categories.get(id)
  if (row === undefined || row.deletedAt !== NOT_DELETED) {
    return undefined
  }
  return toCategory(row)
}

export async function createCategory(input: CreateCategoryInput): Promise<Category> {
  const timestamp = now()
  const sortOrder = input.sortOrder ?? (await db.categories.count())

  const row: CategoryRow = {
    id: newId(),
    label: input.label,
    color: input.color,
    icon: input.icon,
    sortOrder,
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: NOT_DELETED,
  }

  await db.categories.add(row)
  return toCategory(row)
}

export async function updateCategory(id: Uuid, changes: CategoryChanges): Promise<Category> {
  return db.transaction('rw', db.categories, async () => {
    const current = await db.categories.get(id)
    if (current === undefined) {
      throw new NotFoundError('category', id)
    }

    const patch: Partial<CategoryRow> = { updatedAt: nextUpdatedAt(current.updatedAt) }
    if (changes.label !== undefined) patch.label = changes.label
    if (changes.color !== undefined) patch.color = changes.color
    if (changes.icon !== undefined) patch.icon = changes.icon
    if (changes.sortOrder !== undefined) patch.sortOrder = changes.sortOrder

    await db.categories.update(id, patch)
    return toCategory({ ...current, ...patch })
  })
}

export async function softDeleteCategory(id: Uuid): Promise<void> {
  return db.transaction('rw', db.categories, async () => {
    const current = await db.categories.get(id)
    if (current === undefined) {
      throw new NotFoundError('category', id)
    }
    const timestamp = nextUpdatedAt(current.updatedAt)
    await db.categories.update(id, { deletedAt: timestamp, updatedAt: timestamp })
  })
}

export async function restoreCategory(id: Uuid): Promise<void> {
  return db.transaction('rw', db.categories, async () => {
    const current = await db.categories.get(id)
    if (current === undefined) {
      throw new NotFoundError('category', id)
    }
    const timestamp = nextUpdatedAt(current.updatedAt)
    await db.categories.update(id, { deletedAt: NOT_DELETED, updatedAt: timestamp })
  })
}
