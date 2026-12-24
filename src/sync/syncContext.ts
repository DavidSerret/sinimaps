/** Estado de la sincronizacion: contrato y hook. */
import { createContext, useContext } from 'react'

export type SyncStatus =
  /** Sin sesion: solo modo local. */
  | 'off'
  | 'offline'
  | 'syncing'
  | 'synced'
  /** Hay cambios esperando su turno. */
  | 'pending'
  | 'error'
  /** Los datos de este navegador se sincronizaron con otra cuenta. */
  | 'otherAccount'

export interface Sync {
  status: SyncStatus
  /** Cambios de este dispositivo que faltan por subir. */
  pending: number
  /** El motivo, si `status` es `error`. */
  error: string | null
  /** Cuando termino bien la ultima vez desde que se abrio la app. */
  lastSyncedAt: number | null
  /** Ya no va a llegar nada del primer intento: o ha terminado o no lo hay. */
  settled: boolean
  syncNow: () => void
  /** Acepta sumar los datos de este navegador a la cuenta actual. */
  joinAccount: () => void
}

export const SyncContext = createContext<Sync>({
  status: 'off',
  pending: 0,
  error: null,
  lastSyncedAt: null,
  settled: true,
  syncNow: () => undefined,
  joinAccount: () => undefined,
})

export function useSync(): Sync {
  return useContext(SyncContext)
}
