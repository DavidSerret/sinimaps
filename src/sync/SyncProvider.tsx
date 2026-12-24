/**
 * Decide cuando sincronizar y publica el estado.
 *
 * Sincroniza al iniciar sesion, al abrir la app o volver a ella, al recuperar la
 * conexion y poco despues de cada cambio. Sin sesion no hace nada.
 */
import type { ReactNode } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useAuth } from '../auth/authContext'
import { useConnectivity } from '../connectivity/connectivityContext'
import { usePendingChanges } from '../db/hooks'
import { OtherAccountError, adoptAccount } from '../db/repositories/sync'
import { syncOnce } from './engine'
import { SyncError } from './errors'
import type { Scheduler, SchedulerState } from './scheduler'
import { createScheduler } from './scheduler'
import { openRemote } from './supabaseRemote'
import type { Sync, SyncStatus } from './syncContext'
import { SyncContext } from './syncContext'

interface Progress {
  /** De que cuenta es: al cambiar de sesion, lo anterior no cuenta. */
  userId: string
  state: SchedulerState
  settled: boolean
  lastSyncedAt: number | null
}

function errorMessage(error: unknown): string {
  return (error instanceof SyncError ? error : new SyncError('unknown')).message
}

export function SyncProvider({ children }: { children: ReactNode }) {
  const { session, getClient } = useAuth()
  const { online } = useConnectivity()
  const userId = session.status === 'signedIn' ? session.userId : null
  const pending = usePendingChanges(userId !== null)
  const [latest, setLatest] = useState<Progress | null>(null)
  const scheduler = useRef<Scheduler | null>(null)

  useEffect(() => {
    if (userId === null || !online) {
      return
    }

    const controller = new AbortController()
    const created = createScheduler(
      async () => {
        await syncOnce(await openRemote(getClient, userId), userId, controller.signal)
      },
      (state) => {
        if (state.phase === 'failed') {
          console.error('Ha fallado la sincronizacion:', state.error)
        }
        setLatest((current) => {
          const previous = current?.userId === userId ? current : null
          return {
            userId,
            state,
            settled: state.phase !== 'syncing' || previous?.settled === true,
            lastSyncedAt: state.phase === 'idle' ? Date.now() : (previous?.lastSyncedAt ?? null),
          }
        })
      },
    )
    scheduler.current = created
    created.now()

    // En el movil, abrir la app suele ser volver a una que seguia en memoria.
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        created.now()
      }
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      controller.abort()
      created.stop()
      scheduler.current = null
    }
  }, [getClient, online, userId])

  // `pending` es un objeto nuevo en cada cambio de la base, aunque el numero sea el
  // mismo: volver a editar un spot que ya esperaba alarga la espera.
  useEffect(() => {
    if (pending.count > 0) {
      scheduler.current?.soon()
    }
  }, [pending])

  const syncNow = useCallback(() => {
    scheduler.current?.now()
  }, [])

  const joinAccount = useCallback(() => {
    if (userId !== null) {
      adoptAccount(userId)
        .then(() => {
          scheduler.current?.now()
        })
        .catch((cause: unknown) => {
          console.error('No se ha podido cambiar de cuenta:', cause)
        })
    }
  }, [userId])

  const value = useMemo<Sync>(() => {
    const progress = latest?.userId === userId ? latest : null
    const state = progress?.state ?? { phase: 'syncing' }

    let status: SyncStatus
    if (userId === null) {
      status = 'off'
    } else if (state.phase === 'failed' && state.error instanceof OtherAccountError) {
      status = 'otherAccount'
    } else if (!online) {
      status = 'offline'
    } else if (state.phase === 'syncing') {
      status = 'syncing'
    } else if (state.phase === 'failed') {
      status = 'error'
    } else {
      status = pending.count > 0 ? 'pending' : 'synced'
    }

    return {
      status,
      pending: pending.count,
      error: status === 'error' && state.phase === 'failed' ? errorMessage(state.error) : null,
      lastSyncedAt: progress?.lastSyncedAt ?? null,
      settled: userId === null || !online || progress?.settled === true,
      syncNow,
      joinAccount,
    }
  }, [joinAccount, latest, online, pending, syncNow, userId])

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>
}
