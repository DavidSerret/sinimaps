/**
 * Lo que la sincronizacion guarda en este dispositivo.
 *
 * No hay una cola aparte que alguien pueda olvidarse de rellenar. De cada fila se
 * anota que version tiene el servidor (`syncMarks`), y esta pendiente toda la que
 * sea mas nueva que su marca. Como cualquier escritura avanza `updatedAt`, un
 * cambio queda en cola en el mismo instante en que se guarda, y sigue ahi aunque
 * se cierre la app a medias.
 *
 * Las fotos quedan fuera: todavia no se sincronizan.
 */
import type { Table } from 'dexie'
import Dexie from 'dexie'

import type { SyncMark } from '../client'
import { db } from '../client'
import { mergeRow, mergeSpotRow } from '../merge'
import {
  CATEGORY_COLUMNS,
  SPOT_COLUMNS,
  TRIP_COLUMNS,
  TRIP_STOP_COLUMNS,
  fromRemote,
  toRemote,
} from '../remoteRows'
import type { RowBase, SpotRow } from '../rows'
import { fromBase, fromSpot, toCategory, toSpot, toTrip, toTripStop } from '../rows'
import type { Category, Spot, Timestamp, Trip, TripStop, Uuid } from '../types'

/** Las categorias van primero para que los spots no lleguen antes que la suya. */
export const SYNC_TABLES = ['categories', 'spots', 'trips', 'tripStops'] as const
export type SyncTable = (typeof SYNC_TABLES)[number]

/** Una fila con los nombres de columna de Postgres. */
export type RemoteRecord = Record<string, unknown>

/** Los relojes de una fila. Solo los spots tienen el segundo. */
interface Clocks {
  updatedAt: Timestamp
  coordsUpdatedAt: Timestamp
}

export interface PendingRow {
  record: RemoteRecord
  mark: SyncMark
}

/** Este navegador ya se ha sincronizado con otra cuenta. */
export class OtherAccountError extends Error {
  constructor() {
    super('Los datos de este navegador son de otra cuenta')
    this.name = 'OtherAccountError'
  }
}

const OWNER = 'owner'

const CODECS: {
  [T in SyncTable]: {
    encode: (row: never) => object
    decode: (record: never) => RowBase
  }
} = {
  categories: {
    encode: (row: Parameters<typeof toCategory>[0]) => toRemote(CATEGORY_COLUMNS, toCategory(row)),
    decode: (record: never) =>
      fromBase(fromRemote<Category, typeof CATEGORY_COLUMNS>(CATEGORY_COLUMNS, record)),
  },
  spots: {
    encode: (row: SpotRow) => toRemote(SPOT_COLUMNS, toSpot(row)),
    decode: (record: never) =>
      fromSpot(fromRemote<Spot, typeof SPOT_COLUMNS>(SPOT_COLUMNS, record)),
  },
  trips: {
    encode: (row: Parameters<typeof toTrip>[0]) => toRemote(TRIP_COLUMNS, toTrip(row)),
    decode: (record: never) =>
      fromBase(fromRemote<Trip, typeof TRIP_COLUMNS>(TRIP_COLUMNS, record)),
  },
  tripStops: {
    encode: (row: Parameters<typeof toTripStop>[0]) => toRemote(TRIP_STOP_COLUMNS, toTripStop(row)),
    decode: (record: never) =>
      fromBase(fromRemote<TripStop, typeof TRIP_STOP_COLUMNS>(TRIP_STOP_COLUMNS, record)),
  },
}

function tableOf(name: SyncTable): Table<RowBase, Uuid> {
  return db.table<RowBase, Uuid>(name)
}

function clocksOf(row: RowBase): Clocks {
  return {
    updatedAt: row.updatedAt,
    coordsUpdatedAt: (row as Partial<SpotRow>).coordsUpdatedAt ?? 0,
  }
}

function isPending(row: RowBase, mark: SyncMark | undefined): boolean {
  const { updatedAt, coordsUpdatedAt } = clocksOf(row)
  return mark === undefined || updatedAt > mark.updatedAt || coordsUpdatedAt > mark.coordsUpdatedAt
}

async function pendingRows(table: SyncTable): Promise<RowBase[]> {
  const rows = await tableOf(table).toArray()
  const marks = await db.syncMarks
    .where('[table+id]')
    .between([table, Dexie.minKey], [table, Dexie.maxKey])
    .toArray()
  const byId = new Map(marks.map((mark) => [mark.id, mark]))
  return rows.filter((row) => isPending(row, byId.get(row.id)))
}

/** Lo que falta por subir de una tabla. */
export async function readPending(table: SyncTable): Promise<PendingRow[]> {
  const rows = await pendingRows(table)
  return rows.map((row) => ({
    record: CODECS[table].encode(row as never) as RemoteRecord,
    mark: { table, id: row.id, ...clocksOf(row) },
  }))
}

/**
 * Cuantas filas faltan por subir. Es un objeto nuevo en cada cambio de la base, y
 * eso avisa de que se ha vuelto a editar algo que ya estaba pendiente.
 */
export async function countPending(): Promise<{ count: number }> {
  let count = 0
  for (const table of SYNC_TABLES) {
    count += (await pendingRows(table)).length
  }
  return { count }
}

/**
 * Asigna los datos de este navegador a una cuenta, si aun no tienen ninguna.
 *
 * @returns `false` si ya son de otra: mezclarlos es decision del usuario.
 */
export async function claimOwner(userId: Uuid): Promise<boolean> {
  return db.transaction('rw', db.syncState, async () => {
    const owner = await db.syncState.get(OWNER)
    if (owner === undefined) {
      await db.syncState.put({ key: OWNER, value: userId })
      return true
    }
    return owner.value === userId
  })
}

/** Pasa a sincronizar con otra cuenta: todo lo local vuelve a estar pendiente. */
export async function adoptAccount(userId: Uuid): Promise<void> {
  await db.transaction('rw', db.syncState, db.syncMarks, async () => {
    await db.syncState.clear()
    await db.syncMarks.clear()
    await db.syncState.put({ key: OWNER, value: userId })
  })
}

/** Compara campo a campo: el orden de las claves cambia al pasar por el servidor. */
function isSame<T extends object>(current: T | undefined, next: T): boolean {
  return (
    current !== undefined &&
    (Object.keys(next) as (keyof T)[]).every(
      (key) => JSON.stringify(current[key]) === JSON.stringify(next[key]),
    )
  )
}

/** Dentro de la transaccion: la cuenta puede haber cambiado durante la peticion. */
async function assertOwner(userId: Uuid): Promise<void> {
  if ((await db.syncState.get(OWNER))?.value !== userId) {
    throw new OtherAccountError()
  }
}

/** Anota lo subido. Si una fila se ha editado mientras tanto, sigue pendiente. */
export async function markPushed(userId: Uuid, marks: readonly SyncMark[]): Promise<void> {
  await db.transaction('rw', db.syncState, db.syncMarks, async () => {
    await assertOwner(userId)
    await db.syncMarks.bulkPut([...marks])
  })
}

/** El ultimo cambio del servidor que ya se ha bajado, o 0. */
export async function readCursor(table: SyncTable): Promise<number> {
  return Number((await db.syncState.get(`cursor:${table}`))?.value ?? 0)
}

/**
 * Fusiona lo que llega del servidor y avanza el cursor, todo o nada: si la app se
 * cierra a medias, esa pagina se vuelve a pedir.
 */
export async function applyRemote(
  userId: Uuid,
  table: SyncTable,
  records: readonly RemoteRecord[],
  cursor: number,
): Promise<void> {
  const incoming = records.map((record) => CODECS[table].decode(record as never))
  const target = tableOf(table)

  await db.transaction('rw', target, db.syncMarks, db.syncState, async () => {
    await assertOwner(userId)
    // Lo que se acaba de subir vuelve a bajar identico. Escribirlo otra vez haria
    // repintar la lista y el mapa para nada.
    const current = await target.bulkGet(incoming.map((row) => row.id))
    await target.bulkPut(
      incoming.flatMap((row, index) => {
        const local = current[index]
        if (local === undefined) {
          return row
        }
        // En un empate manda el servidor, o cada dispositivo se quedaria con el suyo.
        const merged =
          table === 'spots'
            ? mergeSpotRow(local as SpotRow, row as SpotRow, 'incoming')
            : mergeRow(local, row, 'incoming')
        return isSame(local, merged) ? [] : merged
      }),
    )

    const marks = incoming.map((row): SyncMark => ({ table, id: row.id, ...clocksOf(row) }))
    const known = await db.syncMarks.bulkGet(marks.map((mark) => [mark.table, mark.id]))
    await db.syncMarks.bulkPut(marks.filter((mark, index) => !isSame(known[index], mark)))
    await db.syncState.put({ key: `cursor:${table}`, value: cursor })
  })
}
