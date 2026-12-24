/** Indicador fijo sobre el mapa: de un vistazo, completo o degradado. */
import { CloudOff, RotateCw, Wifi, WifiOff } from 'lucide-react'

import { useConnectivity } from './connectivityContext'

const BASE =
  'absolute top-3 left-3 z-20 flex max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium shadow-md ring-1'
const DEGRADED = `${BASE} bg-amber-50 text-amber-900 ring-amber-300`

export function ConnectionBadge() {
  const { online, google } = useConnectivity()

  if (!online) {
    return (
      <p role="status" aria-label="Conexión" className={DEGRADED}>
        <WifiOff aria-hidden className="size-4" />
        <span>
          Sin conexión
          {/* En movil no cabe junto a los controles del mapa. */}
          <span className="sr-only sm:not-sr-only">: solo tus datos guardados</span>
        </span>
      </p>
    )
  }

  if (google === 'failed') {
    return (
      <div role="status" aria-label="Conexión" className={DEGRADED}>
        <CloudOff aria-hidden className="size-4" />
        Google no disponible
        <button
          type="button"
          onClick={() => {
            window.location.reload()
          }}
          className="flex items-center gap-1 font-semibold underline"
        >
          <RotateCw aria-hidden className="size-3" />
          Recargar
        </button>
      </div>
    )
  }

  return (
    <p
      role="status"
      aria-label="Conexión"
      className={`${BASE} bg-white text-slate-700 ring-slate-200`}
    >
      <Wifi
        aria-hidden
        className={`size-4 ${google === 'ready' ? 'text-emerald-600' : 'text-slate-400'}`}
      />
      {google === 'ready' ? 'En línea' : 'Conectando...'}
    </p>
  )
}
