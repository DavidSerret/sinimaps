/**
 * Cliente Dexie de SiniMaps.
 *
 * Ningun componente debe importar este modulo: el acceso a datos pasa siempre
 * por `src/db/repositories`.
 */
import Dexie, { type EntityTable, type Transaction } from 'dexie'

import { DATABASE_NAME } from './constants'
import type { CategoryRow, PhotoRow, SpotRow, TripRow, TripStopRow } from './rows'
import {
  CATEGORY_ID_DEPORTE,
  CATEGORY_ID_EDUCACION,
  CATEGORY_ID_SPOT,
  buildSeedCategoryRows,
} from './seed'
import type { Uuid } from './types'

/**
 * Inserta en una base ya existente categorias que se han sumado a la semilla.
 *
 * Solo anade filas, y solo las que falten: las demas pueden estar editadas,
 * borradas o reordenadas por el usuario. Cada version enumera las suyas en vez
 * de anadir "todo lo que falte", para que una migracion ya publicada no cambie
 * de efecto cuando la semilla crezca.
 */
async function addMissingCategories(tx: Transaction, ids: readonly Uuid[]): Promise<void> {
  const table = tx.table<CategoryRow, string>('categories')
  const existing = await table.toArray()
  const present = new Set(existing.map((row) => row.id))
  const missing = buildSeedCategoryRows().filter(
    (row) => ids.includes(row.id) && !present.has(row.id),
  )

  // Al final de lo que haya, que puede incluir categorias propias.
  const next = Math.max(-1, ...existing.map((row) => row.sortOrder)) + 1
  await table.bulkAdd(missing.map((row, index) => ({ ...row, sortOrder: next + index })))
}

export class SiniMapsDatabase extends Dexie {
  declare spots: EntityTable<SpotRow, 'id'>
  declare categories: EntityTable<CategoryRow, 'id'>
  declare photos: EntityTable<PhotoRow, 'id'>
  declare trips: EntityTable<TripRow, 'id'>
  declare tripStops: EntityTable<TripStopRow, 'id'>

  constructor(name: string = DATABASE_NAME) {
    super(name)

    // Notas sobre los indices:
    // - `deletedAt` se indexa como numero (0 = vivo), nunca como null.
    // - `visited` se indexa como 0 | 1, porque los booleanos no son claves.
    // - los compuestos `[deletedAt+X]` son los que usan las listas, que
    //   siempre excluyen los borrados logicos.
    // - `*tags` es multiEntry: indexa cada etiqueta por separado.
    // - `startDate` de trips NO se indexa a proposito: admite null y quedaria
    //   fuera del indice de forma silenciosa.
    this.version(1).stores({
      spots: [
        'id',
        'googlePlaceId',
        'categoryId',
        'visited',
        'city',
        'country',
        'coordsFetchedAt',
        'updatedAt',
        'deletedAt',
        '*tags',
        '[deletedAt+updatedAt]',
        '[deletedAt+categoryId]',
        '[deletedAt+visited]',
        '[deletedAt+city]',
      ].join(', '),
      categories: ['id', 'sortOrder', 'deletedAt', '[deletedAt+sortOrder]'].join(', '),
      photos: ['id', 'spotId', 'deletedAt', '[deletedAt+spotId]'].join(', '),
      trips: ['id', 'updatedAt', 'deletedAt', '[deletedAt+updatedAt]'].join(', '),
      tripStops: [
        'id',
        'tripId',
        'spotId',
        'deletedAt',
        '[deletedAt+tripId]',
        '[tripId+dayIndex+sortOrder]',
      ].join(', '),
    })

    // `placeMissingSince` no se indexa: admite null y solo se lee junto al spot.
    this.version(2).upgrade((tx) =>
      tx
        .table<SpotRow, string>('spots')
        .toCollection()
        .modify((row) => {
          row.placeMissingSince = null
        }),
    )

    // Categorias nuevas para las bases que ya existian.
    this.version(3).upgrade((tx) =>
      addMissingCategories(tx, [CATEGORY_ID_EDUCACION, CATEGORY_ID_SPOT]),
    )
    this.version(4).upgrade((tx) => addMissingCategories(tx, [CATEGORY_ID_DEPORTE]))

    // Solo se dispara al crear la base por primera vez.
    this.on('populate', (tx) => {
      void tx.table<CategoryRow, string>('categories').bulkAdd(buildSeedCategoryRows())
    })
  }
}

export const db = new SiniMapsDatabase()
