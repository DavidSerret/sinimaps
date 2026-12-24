/** La sincronizacion en el panel de la cuenta: que pasa y el boton para forzarla. */
import { RefreshCw } from 'lucide-react'

import { useSync } from './syncContext'
import { pendingText } from './text'

const BUTTON =
  'flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300'

function time(at: number): string {
  return new Date(at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })
}

export function SyncDetails() {
  const { status, pending, error, lastSyncedAt, syncNow, joinAccount } = useSync()
  if (status === 'off') {
    return null
  }

  if (status === 'otherAccount') {
    return (
      <section aria-label="Sincronización" className="space-y-3 rounded-lg bg-amber-50 p-3">
        <p className="text-sm text-amber-900">
          Los datos de este navegador se sincronizaron con otra cuenta. Si continúas, se sumarán a
          los de esta y estarán en las dos.
        </p>
        <button type="button" onClick={joinAccount} className={BUTTON}>
          Sumarlos a esta cuenta
        </button>
      </section>
    )
  }

  return (
    <section aria-label="Sincronización" className="space-y-3 rounded-lg bg-slate-50 p-3">
      {error !== null && (
        <p role="alert" className="text-sm text-red-800">
          {error} Tus cambios están guardados aquí y se volverá a intentar solo.
        </p>
      )}
      <p className="text-sm text-slate-700">
        {pending > 0 ? `${pendingText(pending)}.` : 'No hay cambios por subir.'}
        {status === 'offline' && ' Se sincronizará al recuperar la conexión.'}
        {lastSyncedAt !== null && ` Última vez a las ${time(lastSyncedAt)}.`}
      </p>
      <button
        type="button"
        onClick={syncNow}
        disabled={status === 'syncing' || status === 'offline'}
        className={BUTTON}
      >
        <RefreshCw aria-hidden className={`size-4 ${status === 'syncing' ? 'animate-spin' : ''}`} />
        {status === 'syncing' ? 'Sincronizando...' : 'Sincronizar ahora'}
      </button>
    </section>
  )
}
