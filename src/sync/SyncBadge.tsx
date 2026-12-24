/** Estado de la sincronizacion, junto al de la conexion. Abre la cuenta. */
import { Cloud, CloudAlert, CloudUpload, RefreshCw } from 'lucide-react'

import { pendingText } from './text'
import { useSync } from './syncContext'

const BASE =
  'flex max-w-full items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium shadow-md ring-1'
const NORMAL = `${BASE} bg-white text-slate-700 ring-slate-200 hover:bg-slate-50`
const WARNING = `${BASE} bg-amber-50 text-amber-900 ring-amber-300 hover:bg-amber-100`

export function SyncBadge({ onOpen }: { onOpen: () => void }) {
  const { status, pending } = useSync()

  // Sin red y sin nada que subir, el aviso de conexion ya lo dice todo.
  if (status === 'off' || (status === 'offline' && pending === 0)) {
    return null
  }

  const [Icon, text] = {
    offline: [CloudUpload, pendingText(pending)] as const,
    pending: [CloudUpload, pendingText(pending)] as const,
    syncing: [RefreshCw, 'Sincronizando...'] as const,
    synced: [Cloud, 'Sincronizado'] as const,
    error: [CloudAlert, 'Error al sincronizar'] as const,
    otherAccount: [CloudAlert, 'Sincronización en pausa'] as const,
  }[status]

  return (
    <button
      type="button"
      onClick={onOpen}
      className={status === 'error' || status === 'otherAccount' ? WARNING : NORMAL}
    >
      <Icon
        aria-hidden
        className={`size-4 shrink-0 ${status === 'synced' ? 'text-emerald-600' : ''} ${status === 'syncing' ? 'animate-spin' : ''}`}
      />
      <span role="status" aria-label="Sincronización">
        {text}
      </span>
    </button>
  )
}
