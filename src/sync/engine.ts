/**
 * Una sincronizacion completa: subir lo pendiente y bajar lo nuevo.
 *
 * Primero se sube. El servidor se queda con la ultima version de cada fila, y lo
 * que se baja despues ya es el resultado de la fusion. Por eso la primera vez no es
 * un caso aparte: todo lo local esta pendiente y el cursor empieza en cero, asi que
 * lo que solo existe en un lado acaba en los dos.
 *
 * Se puede interrumpir en cualquier punto. Lo que no llego a anotarse se repite la
 * proxima vez, y repetir una subida o una bajada no cambia nada.
 */
import type { PendingRow, RemoteRecord, SyncTable } from '../db/repositories/sync'
import {
  OtherAccountError,
  SYNC_TABLES,
  applyRemote,
  claimOwner,
  markPushed,
  readCursor,
  readPending,
} from '../db/repositories/sync'
import { SyncError } from './errors'

export interface SyncRemote {
  /** Todo o nada. Lanza `SyncError`. */
  push: (table: SyncTable, records: readonly RemoteRecord[]) => Promise<void>
  /** Las filas posteriores al cursor, en orden y como mucho `limit`. */
  pull: (table: SyncTable, cursor: number, limit: number) => Promise<RemoteRecord[]>
}

const PUSH_BATCH = 200
/** Por debajo de las 1000 filas que Supabase devuelve como maximo. */
const PULL_PAGE = 500

/**
 * Sube un lote. Si el servidor rechaza alguna fila lo parte en dos hasta aislarla,
 * para que una fila mala no retenga a las demas.
 *
 * @returns cuantas ha rechazado. Siguen pendientes.
 */
async function pushBatch(
  remote: SyncRemote,
  userId: string,
  table: SyncTable,
  rows: readonly PendingRow[],
): Promise<number> {
  try {
    await remote.push(
      table,
      rows.map((row) => row.record),
    )
  } catch (cause) {
    if (!(cause instanceof SyncError) || cause.kind !== 'rejected') {
      throw cause
    }
    if (rows.length === 1) {
      console.error(`El servidor no admite una fila de ${table}:`, rows[0]?.mark.id, cause)
      return 1
    }
    const half = Math.ceil(rows.length / 2)
    return (
      (await pushBatch(remote, userId, table, rows.slice(0, half))) +
      (await pushBatch(remote, userId, table, rows.slice(half)))
    )
  }
  await markPushed(
    userId,
    rows.map((row) => row.mark),
  )
  return 0
}

export async function syncOnce(
  remote: SyncRemote,
  userId: string,
  signal?: AbortSignal,
): Promise<void> {
  if (!(await claimOwner(userId))) {
    throw new OtherAccountError()
  }

  let rejected = 0
  for (const table of SYNC_TABLES) {
    const pending = await readPending(table)
    for (let start = 0; start < pending.length; start += PUSH_BATCH) {
      signal?.throwIfAborted()
      rejected += await pushBatch(remote, userId, table, pending.slice(start, start + PUSH_BATCH))
    }
  }

  for (const table of SYNC_TABLES) {
    let page: RemoteRecord[]
    do {
      signal?.throwIfAborted()
      const cursor = await readCursor(table)
      page = await remote.pull(table, cursor, PULL_PAGE)
      if (page.length > 0) {
        await applyRemote(userId, table, page, Number(page.at(-1)?.['server_seq']))
      }
    } while (page.length === PULL_PAGE)
  }

  if (rejected > 0) {
    throw new SyncError('rejected')
  }
}
