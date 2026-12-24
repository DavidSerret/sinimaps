/**
 * Ficha de un spot: lo mio, guardado, y lo de Google, en vivo.
 *
 * Es el UNICO punto de la app que muestra contenido de Place Details. Los
 * marcadores y la lista se pintan solo con IndexedDB; pedir la ficha por cada
 * uno seria renderizar contenido de Places en masa y multiplicar la factura.
 * El barrido de arranque tambien llama, pero solo pide coordenadas.
 *
 * Orden de render deliberado: mis datos primero, la seccion de Google despues y
 * como bloque independiente. Si Google falla, la ficha sigue siendo util. Ese
 * es el caso que gobierna el diseno, no el camino feliz.
 *
 * ESCRITURAS EN DEXIE DESDE AQUI: solo `refreshCoordinatesIfStale`, que puede
 * escribir `lat`, `lng` y `coordsFetchedAt`, y esta justificada en el
 * repositorio. Las ediciones de mis campos las hace `SpotDetailMine`.
 */
import { TriangleAlert, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { isDegraded, useConnectivity } from '../connectivity/connectivityContext'
import { useSpot } from '../db/hooks'
import { refreshCoordinatesIfStale } from '../db/repositories/spots'
import type { PlaceDetails } from '../places/client'
import { PlacesError } from '../places/client'
import { clearCachedDetails, getOrFetchDetails } from '../places/detailsCache'
import { usePlaceDetailsFetcher } from '../places/hooks'
import { SpotDetailGoogle } from './SpotDetailGoogle'
import { SpotDetailMine } from './SpotDetailMine'
import { useSpotSelection } from './selectionContext'

/** Cuanto hay que arrastrar hacia abajo para que la hoja se cierre. */
const DISMISS_THRESHOLD_PX = 100

/**
 * Resultado de una peticion, etiquetado con la peticion que lo produjo.
 *
 * Guardar la clave junto al resultado da dos cosas: "cargando" pasa a ser un
 * derivado (hay peticion en curso pero el resultado es de otra) y una respuesta
 * que llega tarde no puede pisar a una mas nueva.
 */
interface DetailsResult {
  key: string
  details: PlaceDetails | null
  error: string | null
}

export function SpotDetail() {
  const { selection, clearSelection } = useSpotSelection()
  const spot = useSpot(selection?.spotId)
  const fetchDetails = usePlaceDetailsFetcher()
  const connectivity = useConnectivity()

  const [result, setResult] = useState<DetailsResult | null>(null)
  /** Sube en cada reintento para forzar una peticion nueva. */
  const [attempt, setAttempt] = useState(0)
  const [dragOffset, setDragOffset] = useState(0)

  const dragStart = useRef<number | null>(null)
  const placeId = spot?.googlePlaceId
  const requestKey = placeId === undefined ? null : `${placeId}#${String(attempt)}`

  // Escape cierra. Se registra solo mientras la ficha esta abierta.
  useEffect(() => {
    if (selection === null) {
      return
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        clearSelection()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [selection, clearSelection])

  useEffect(() => {
    if (placeId === undefined || requestKey === null || fetchDetails === null) {
      return
    }

    let active = true

    // `getOrFetchDetails` resuelve del cache en memoria si ya se pidio en esta
    // sesion, y solo entonces llama a Google. Reabrir la misma ficha no factura.
    getOrFetchDetails(placeId, fetchDetails)
      .then((details) => {
        if (active) {
          setResult({ key: requestKey, details, error: null })
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setResult({
            key: requestKey,
            details: null,
            error:
              cause instanceof PlacesError
                ? cause.message
                : 'No se han podido cargar los datos de Google.',
          })
        }
      })

    return () => {
      active = false
    }
  }, [placeId, requestKey, fetchDetails])

  // Solo vale el resultado de la peticion actual.
  const fresh = result !== null && result.key === requestKey
  const details = fresh ? result.details : null
  // Sin la libreria de Google no hay a quien preguntar, y reintentar no sirve.
  const unreachable = fetchDetails === null && isDegraded(connectivity)
  const error = unreachable
    ? 'Sin acceso a Google. Sus datos volverán al recuperar la conexión y recargar.'
    : fresh
      ? result.error
      : null
  const loading = requestKey !== null && fetchDetails !== null && !fresh

  // Refresco de coordenadas: se aprovecha el Place ya cargado en vez de gastar
  // otra llamada. Solo escribe si han pasado los 30 dias; la comprobacion vive
  // en el repositorio, que es donde esta explicado por que se permite.
  const location = details?.location ?? null

  useEffect(() => {
    if (spot === undefined || location === null) {
      return
    }

    void refreshCoordinatesIfStale(spot, location)
  }, [spot, location])

  const retry = useCallback(() => {
    if (placeId !== undefined) {
      clearCachedDetails(placeId)
    }
    setAttempt((current) => current + 1)
  }, [placeId])

  const handlePointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    dragStart.current = event.clientY
    event.currentTarget.setPointerCapture(event.pointerId)
  }, [])

  const handlePointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (dragStart.current === null) {
      return
    }
    // Solo hacia abajo: arrastrar hacia arriba no debe despegar la hoja.
    setDragOffset(Math.max(0, event.clientY - dragStart.current))
  }, [])

  const handlePointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (dragStart.current === null) {
        return
      }
      const travelled = event.clientY - dragStart.current
      dragStart.current = null
      event.currentTarget.releasePointerCapture(event.pointerId)
      setDragOffset(0)

      if (travelled > DISMISS_THRESHOLD_PX) {
        clearSelection()
      }
    },
    [clearSelection],
  )

  if (selection === null) {
    return null
  }

  // `useSpot` devuelve `undefined` mientras carga y tambien si el spot ya no
  // existe. Un panel vacio es mejor que uno con datos de otro spot.
  if (spot === undefined) {
    return null
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Ficha de ${spot.name}`}
      style={dragOffset > 0 ? { transform: `translateY(${String(dragOffset)}px)` } : undefined}
      className="absolute inset-0 z-40 flex flex-col bg-white shadow-2xl sm:relative sm:inset-auto sm:col-start-1 sm:row-start-1 sm:w-96 sm:border-l sm:border-slate-200 lg:col-start-3"
    >
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="shrink-0 touch-none pt-2 pb-1 sm:hidden"
      >
        <span aria-hidden className="mx-auto block h-1.5 w-10 rounded-full bg-slate-300" />
      </div>

      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <h2 className="truncate font-semibold text-slate-900">{spot.name}</h2>
        <button
          type="button"
          onClick={clearSelection}
          aria-label="Cerrar ficha"
          className="shrink-0 rounded-full p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
        >
          <X aria-hidden className="size-5" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {spot.placeMissingSince !== null && (
          <div
            role="note"
            className="m-4 mb-0 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
          >
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <p>
              Google ya no reconoce este sitio: puede que haya cerrado. Tus notas siguen aquí, y la
              posición es la última conocida.
            </p>
          </div>
        )}

        {/* `key` remonta el formulario al cambiar de spot, que es como se
            reinician sus campos sin recurrir a un efecto. */}
        <SpotDetailMine key={spot.id} spot={spot} onDeleted={clearSelection} />
        <SpotDetailGoogle
          details={details}
          loading={loading}
          error={error}
          onRetry={unreachable ? null : retry}
        />
      </div>
    </div>
  )
}
