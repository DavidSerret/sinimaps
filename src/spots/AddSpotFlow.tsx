/**
 * Alta de un spot: boton flotante -> buscar en Places -> formulario -> guardar.
 *
 * El ciclo de vida del session token de Places va atado al montaje del panel.
 * Una sesion agrupa todas las pulsaciones de una busqueda con el `fetchFields`
 * final y Google la factura como una sola. Abrir el panel crea la sesion;
 * cerrarlo la desmonta y la tira. Asi no hace falta sincronizar nada a mano ni
 * arriesgarse a reutilizar un token ya consumido.
 *
 * El estado de apertura lo controla App porque el estado vacio de la lista
 * tambien tiene que poder abrirlo.
 */
import { ListPlus, LoaderCircle, Plus, X } from 'lucide-react'
import { useCallback, useState } from 'react'

import { createSpot } from '../db/repositories/spots'
import type { PlaceSuggestion, PlacesSearchSession, ResolvedPlace } from '../places/client'
import { PlacesError } from '../places/client'
import { useSearchSessionFactory } from '../places/hooks'
import { PlaceSearchStep } from './PlaceSearchStep'
import type { SpotFormValues } from './SpotFormStep'
import { SpotFormStep } from './SpotFormStep'

type Stage = { kind: 'search' } | { kind: 'resolving' } | { kind: 'form'; place: ResolvedPlace }

interface AddSpotPanelProps {
  makeSession: () => PlacesSearchSession
  onClose: () => void
  onImportList: (() => void) | undefined
}

function AddSpotPanel({ makeSession, onClose, onImportList }: AddSpotPanelProps) {
  // Una sesion por montaje del panel, creada una sola vez.
  const [session] = useState<PlacesSearchSession>(makeSession)

  const [stage, setStage] = useState<Stage>({ kind: 'search' })
  const [error, setError] = useState<string | null>(null)

  const suggest = useCallback(
    async (input: string): Promise<PlaceSuggestion[]> => session.suggest(input),
    [session],
  )

  const handleSelect = useCallback(
    (placeId: string) => {
      setStage({ kind: 'resolving' })
      setError(null)

      session
        .resolve(placeId)
        .then((place) => {
          setStage({ kind: 'form', place })
        })
        .catch((cause: unknown) => {
          // Si `fetchFields` falla, la sesion no se ha cerrado: se reutiliza
          // para que reintentar no cueste una sesion mas.
          setStage({ kind: 'search' })
          setError(
            cause instanceof PlacesError ? cause.message : 'No se ha podido abrir ese lugar.',
          )
        })
    },
    [session],
  )

  const handleSave = useCallback(
    async (values: SpotFormValues, place: ResolvedPlace) => {
      await createSpot({
        googlePlaceId: place.placeId,
        lat: place.lat,
        lng: place.lng,
        coordsFetchedAt: Date.now(),
        name: values.name,
        categoryId: values.categoryId,
        tags: values.tags,
        notes: values.notes,
        // Vacios a proposito: se poblaran con reverse geocoding de Nominatim,
        // nunca con los address components de Place Details.
        city: '',
        country: '',
      })
      onClose()
    },
    [onClose],
  )

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Añadir spot"
      className="absolute inset-x-0 bottom-0 z-30 flex max-h-[85dvh] flex-col rounded-t-2xl bg-white shadow-2xl sm:inset-y-0 sm:right-0 sm:left-auto sm:max-h-none sm:w-96 sm:rounded-none sm:rounded-l-2xl"
    >
      <header className="flex items-center justify-between border-b border-slate-200 p-4">
        <h2 className="font-semibold text-slate-900">
          {stage.kind === 'form' ? 'Datos del spot' : 'Añadir spot'}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cancelar"
          className="rounded-full p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
        >
          <X aria-hidden className="size-5" />
        </button>
      </header>

      {stage.kind === 'search' && (
        <PlaceSearchStep suggest={suggest} onSelect={handleSelect} externalError={error} />
      )}

      {stage.kind === 'search' && onImportList !== undefined && (
        <button
          type="button"
          onClick={onImportList}
          className="flex shrink-0 items-center justify-center gap-2 border-t border-slate-200 p-3 text-sm font-medium text-sky-700 hover:bg-sky-50"
        >
          <ListPlus aria-hidden className="size-4" />
          ¿Tienes varios? Pega una lista
        </button>
      )}

      {stage.kind === 'resolving' && (
        <p className="flex items-center gap-2 p-4 text-sm text-slate-500">
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          Cargando el lugar...
        </p>
      )}

      {stage.kind === 'form' && (
        <SpotFormStep
          place={stage.place}
          onSave={(values) => handleSave(values, stage.place)}
          onBack={onClose}
        />
      )}
    </div>
  )
}

interface AddSpotFlowProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Abre el importador de listas. */
  onImportList?: () => void
}

export function AddSpotFlow({ open, onOpenChange, onImportList }: AddSpotFlowProps) {
  const makeSession = useSearchSessionFactory()

  const close = useCallback(() => {
    onOpenChange(false)
  }, [onOpenChange])

  if (!open || makeSession === null) {
    return (
      <button
        type="button"
        onClick={() => {
          onOpenChange(true)
        }}
        disabled={makeSession === null}
        // Oculto en movil: alli el boton de anadir vive en el asa de la hoja,
        // porque flotando se superponia al contador y a "Limpiar filtros".
        className="absolute right-6 bottom-6 z-20 hidden items-center gap-2 rounded-full bg-sky-600 py-3 pr-5 pl-4 font-medium text-white shadow-lg transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-400 sm:flex"
      >
        <Plus aria-hidden className="size-5" />
        Añadir spot
      </button>
    )
  }

  return <AddSpotPanel makeSession={makeSession} onClose={close} onImportList={onImportList} />
}
