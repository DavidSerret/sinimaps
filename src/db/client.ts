/**
 * Cliente Dexie de SiniMaps.
 *
 * Ningun componente debe importar este modulo: el acceso a datos pasa siempre
 * por `src/db/repositories`.
 */
import Dexie, { type EntityTable } from 'dexie'

import { DATABASE_NAME } from './constants'
import type { CategoryRow, PhotoRow, SpotRow, TripRow, TripStopRow } from './rows'
import { buildSeedCategoryRows } from './seed'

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

    // Solo se dispara al crear la base por primera vez.
    this.on('populate', (tx) => {
      void tx.table<CategoryRow, string>('categories').bulkAdd(buildSeedCategoryRows())
    })
  }
}

export const db = new SiniMapsDatabase()
