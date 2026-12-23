/** Lo que ocupa el sitio del mapa cuando Google no ha podido cargar. */
import { MapPinOff } from 'lucide-react'

export function MapUnavailable() {
  return (
    <div className="flex size-full items-start justify-center bg-slate-200 px-6 pt-24 text-center sm:items-center sm:pt-0 sm:pl-80">
      <div className="max-w-xs">
        <MapPinOff aria-hidden className="mx-auto size-8 text-slate-400" />
        <p className="mt-3 font-medium text-slate-700">El mapa no está disponible</p>
        <p className="mt-1 text-sm text-slate-500">
          Tus spots, con sus notas y su posición, siguen en la lista.
        </p>
      </div>
    </div>
  )
}
