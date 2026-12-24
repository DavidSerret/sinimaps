/** Las peticiones de la sincronizacion, sobre la API de Supabase. */
import type { SupabaseClient } from '@supabase/supabase-js'

import type { RemoteRecord, SyncTable } from '../db/repositories/sync'
import type { SyncRemote } from './engine'
import { SyncError } from './errors'

const REMOTE_NAMES: Record<SyncTable, string> = {
  categories: 'categories',
  spots: 'spots',
  trips: 'trips',
  tripStops: 'trip_stops',
}

/** Sin limite, una peticion colgada en el movil pararia la sincronizacion. */
const TIMEOUT_MS = 30_000

const MISSING_SCHEMA = new Set(['42P01', '42703', '42P10', 'PGRST204', 'PGRST205'])

function toSyncError(error: { code?: string; message: string }, status: number): SyncError {
  const code = error.code ?? ''
  const options = { cause: error }
  // Clases de Postgres: 22 = dato no valido, 23 = restriccion incumplida.
  if (/^2[23]/u.test(code)) return new SyncError('rejected', options)
  if (MISSING_SCHEMA.has(code)) return new SyncError('schema', options)
  if (status === 401 || code === '42501') return new SyncError('session', options)
  if (status === 0) return new SyncError('network', options)
  return new SyncError('unknown', options)
}

export function createSupabaseRemote(client: SupabaseClient, userId: string): SyncRemote {
  return {
    async push(table, records) {
      const { error, status } = await client
        .from(REMOTE_NAMES[table])
        // Con el usuario escrito: si la sesion cambiase a medias, el servidor las
        // rechazaria en vez de guardarlas en la otra cuenta.
        .upsert(
          records.map((record) => ({ ...record, user_id: userId })),
          { onConflict: 'user_id,id' },
        )
        .abortSignal(AbortSignal.timeout(TIMEOUT_MS))
      if (error !== null) {
        throw toSyncError(error, status)
      }
    },

    async pull(table, cursor, limit) {
      const { data, error, status } = await client
        .from(REMOTE_NAMES[table])
        .select('*')
        .gt('server_seq', cursor)
        .order('server_seq')
        .limit(limit)
        .abortSignal(AbortSignal.timeout(TIMEOUT_MS))
      if (error !== null) {
        throw toSyncError(error, status)
      }
      return data as RemoteRecord[]
    },
  }
}

/** Comprueba que la sesion sirve antes de pedir nada, renovandola si hace falta. */
export async function openRemote(
  getClient: () => Promise<SupabaseClient | null>,
  userId: string,
): Promise<SyncRemote> {
  const client = await getClient()
  if (client === null) {
    throw new SyncError('network')
  }
  const { data, error } = await client.auth.getSession()
  if (data.session?.user.id !== userId) {
    throw new SyncError(error?.name === 'AuthRetryableFetchError' ? 'network' : 'session', {
      cause: error,
    })
  }
  return createSupabaseRemote(client, userId)
}
