/**
 * Alta de un spot: buscar en Places -> formulario -> guardar.
 *
 * El ciclo de vida del session token de Places va atado al montaje del panel.
 * Una sesion agrupa todas las pulsaciones de una busqueda con el `fetchFields`
 * final y Google la factura como una sola. Abrir el panel crea la sesion;
 * cerrarlo la desmonta y la tira. Asi no hace falta sincronizar nada a mano ni
 * arriesgarse a reutilizar un token ya consumido.
 *
 * El estado de apertura lo controla App: los botones que lo abren viven en el
 * panel de la lista, no aqui.
 */
import { FileUp, ListPlus, LoaderCircle } from 'lucide-react'
import { useCallback, useState } from 'react'

import { createSpot } from '../db/repositories/spots'
import type { PlaceSuggestion, PlacesSearchSession, ResolvedPlace } from '../places/client'
import { PlacesError } from '../places/client'
import { useSearchSessionFactory } from '../places/hooks'
import { FlowPanel } from './FlowPanel'
import { PlaceSearchStep } from './PlaceSearchStep'
import type { SpotFormValues } from './SpotFormStep'
import { SpotFormStep } from './SpotFormStep'

type Stage = { kind: 'search' } | { kind: 'resolving' } | { kind: 'form'; place: ResolvedPlace }

interface AddSpotPanelProps {
  makeSession: () => PlacesSearchSession
  onClose: () => void
  onImportList: (() => void) | undefined
  onImportTakeout: (() => void) | undefined
}

const ALTERNATIVE =
  'flex w-full items-center justify-center gap-2 p-3 text-sm font-medium text-sky-700 hover:bg-sky-50'

function AddSpotPanel({ makeSession, onClose, onImportList, onImportTakeout }: AddSpotPanelProps) {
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
    <FlowPanel
      label="Añadir spot"
      title={stage.kind === 'form' ? 'Datos del spot' : 'Añadir spot'}
      closeLabel="Cancelar"
      onClose={onClose}
    >
      {stage.kind === 'search' && (
        <PlaceSearchStep suggest={suggest} onSelect={handleSelect} externalError={error} />
      )}

      {stage.kind === 'search' && (
        <div className="shrink-0 divide-y divide-slate-200 border-t border-slate-200">
          {onImportList !== undefined && (
            <button type="button" onClick={onImportList} className={ALTERNATIVE}>
              <ListPlus aria-hidden className="size-4" />
              ¿Tienes varios? Pega una lista
            </button>
          )}
          {onImportTakeout !== undefined && (
            <button type="button" onClick={onImportTakeout} className={ALTERNATIVE}>
              <FileUp aria-hidden className="size-4" />
              Importar de Google Takeout
            </button>
          )}
        </div>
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
    </FlowPanel>
  )
}

interface AddSpotFlowProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Abre el importador de listas. */
  onImportList?: () => void
  /** Abre el importador de Google Takeout. */
  onImportTakeout?: () => void
}

export function AddSpotFlow({
  open,
  onOpenChange,
  onImportList,
  onImportTakeout,
}: AddSpotFlowProps) {
  const makeSession = useSearchSessionFactory()

  const close = useCallback(() => {
    onOpenChange(false)
  }, [onOpenChange])

  // Si Places aun esta cargando, el panel aparece en cuanto termine.
  if (!open || makeSession === null) {
    return null
  }

  return (
    <AddSpotPanel
      makeSession={makeSession}
      onClose={close}
      onImportList={onImportList}
      onImportTakeout={onImportTakeout}
    />
  )
}
