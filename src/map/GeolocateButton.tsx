/**
 * Boton que centra el mapa en la posicion del usuario.
 *
 * La geolocalizacion falla de varias formas distintas y cada una necesita una
 * salida distinta para el usuario, asi que no se agrupan en un "no se pudo".
 * Ademas, el navegador solo la concede en contextos seguros (https o
 * localhost): en http sirve un PERMISSION_DENIED sin mostrar el permiso.
 */
import { useMap } from '@vis.gl/react-google-maps'
import { Crosshair, LoaderCircle } from 'lucide-react'
import { useCallback, useState } from 'react'

/** Zoom al que se acerca tras localizar. */
const LOCATED_ZOOM = 15

const GEOLOCATION_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 10_000,
  maximumAge: 60_000,
}

function messageForError(error: GeolocationPositionError): string {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return 'Has bloqueado el acceso a tu ubicacion. Actívalo en los permisos del navegador para este sitio y vuelve a intentarlo.'
    case error.TIMEOUT:
      return 'Se ha agotado el tiempo esperando tu ubicacion. Comprueba la cobertura o el GPS e intentalo de nuevo.'
    case error.POSITION_UNAVAILABLE:
      return 'Tu dispositivo no ha podido determinar la ubicacion en este momento.'
    default:
      return 'No se ha podido obtener tu ubicacion.'
  }
}

export function GeolocateButton() {
  const map = useMap()
  const [status, setStatus] = useState<'idle' | 'locating'>('idle')
  const [error, setError] = useState<string | null>(null)

  const locate = useCallback(() => {
    setError(null)

    if (!('geolocation' in navigator)) {
      setError('Este navegador no permite compartir tu ubicacion.')
      return
    }

    if (map === null) {
      return
    }

    setStatus('locating')

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setStatus('idle')
        map.panTo({ lat: position.coords.latitude, lng: position.coords.longitude })
        map.setZoom(LOCATED_ZOOM)
      },
      (positionError) => {
        setStatus('idle')
        setError(messageForError(positionError))
      },
      GEOLOCATION_OPTIONS,
    )
  }, [map])

  const locating = status === 'locating'

  return (
    <div className="m-4 flex max-w-xs flex-col items-end gap-2">
      {error !== null && (
        <p
          role="alert"
          className="rounded-lg bg-slate-900/90 px-3 py-2 text-sm text-slate-100 shadow-lg ring-1 ring-slate-700"
        >
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={locate}
        disabled={locating}
        aria-label="Centrar en mi ubicacion"
        title="Centrar en mi ubicacion"
        className="flex size-11 items-center justify-center rounded-full bg-white text-slate-700 shadow-lg ring-1 ring-slate-300 transition hover:bg-slate-50 disabled:cursor-progress disabled:opacity-70"
      >
        {locating ? (
          <LoaderCircle aria-hidden className="size-5 animate-spin" />
        ) : (
          <Crosshair aria-hidden className="size-5" />
        )}
      </button>
    </div>
  )
}
