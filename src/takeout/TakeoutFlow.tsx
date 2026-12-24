/**
 * Importar de Google Takeout: fichero -> resumen -> consultar -> revisar -> guardar.
 *
 * Como en el importador por pegado, el estado sobrevive a cerrar el panel y nada
 * se escribe hasta guardar.
 */
import { useMemo, useState } from 'react'

import { useConnectivity } from '../connectivity/connectivityContext'
import { PlacesError } from '../places/client'
import { usePlaceCandidateFetcher } from '../places/hooks'
import { FlowPanel } from '../spots/FlowPanel'
import { ImportReviewStep } from '../spots/ImportReviewStep'
import type { NamedPlace } from '../spots/importList'
import { SavedNotice } from '../spots/SavedNotice'
import { useImportReview } from '../spots/useImportReview'
import type { ReadingProgress } from './TakeoutFileStep'
import { TakeoutFileStep } from './TakeoutFileStep'
import { TakeoutPreviewStep } from './TakeoutPreviewStep'
import { planImport } from './plan'
import type { TakeoutData } from './takeout'
import { TakeoutError, readTakeout } from './takeout'

/** Mas corta que la del pegado: aqui pueden ser cientos y cada una es barata. */
const PAUSE_MS = 100

interface TakeoutFlowProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Pasa al importador por pegado los sitios que no vienen identificados. */
  onResolveByName: (places: NamedPlace[]) => void
}

export function TakeoutFlow({ open, onOpenChange, onResolveByName }: TakeoutFlowProps) {
  const { online } = useConnectivity()
  const fetchCandidate = usePlaceCandidateFetcher()
  const review = useImportReview(open, PAUSE_MS)
  const { savedPlaceIds } = review

  const [reading, setReading] = useState<ReadingProgress | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<TakeoutData | null>(null)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set())

  const plan = useMemo(
    () =>
      data === null || savedPlaceIds === undefined
        ? null
        : planImport(
            data.lists.filter((list) => selected.has(list.id)),
            savedPlaceIds,
            gone,
          ),
    [data, gone, savedPlaceIds, selected],
  )

  const read = async (files: File[]) => {
    setReading({ done: 0, total: files.length })
    setError(null)
    try {
      const next = await readTakeout(files, (done, total) => {
        setReading({ done, total })
      })
      setData(next)
      setGone(new Set())
      setSelected(
        new Set(
          next.lists
            .filter(({ entries }) => entries.some((entry) => entry.problem !== 'notMaps'))
            .map((list) => list.id),
        ),
      )
    } catch (cause) {
      if (!(cause instanceof TakeoutError)) {
        console.error('No se ha podido leer el fichero de Takeout:', cause)
      }
      setError(cause instanceof TakeoutError ? cause.message : 'No se ha podido leer el fichero.')
    } finally {
      setReading(null)
    }
  }

  const start = () => {
    if (plan === null || fetchCandidate === null) {
      return
    }
    review.start(plan.rows, async (row) => {
      try {
        return [await fetchCandidate(row.placeId ?? '')]
      } catch (cause) {
        // No es un fallo que reintentar: el identificador no vale. El sitio pasa
        // a los que se resuelven por su nombre, aunque se descarte la revision.
        if (
          cause instanceof PlacesError &&
          (cause.kind === 'notFound' || cause.kind === 'invalidId')
        ) {
          setGone((current) => new Set([...current, row.placeId ?? '']))
          return []
        }
        throw cause
      }
    })
  }

  // Los de esta revision que Google no ha reconocido, y con que buscarlos.
  const unrecognised = (review.rows ?? []).filter(
    (row) => row.search === 'done' && row.candidates.length === 0 && !row.discarded,
  )
  const ids = new Set(unrecognised.map((row) => row.placeId))
  const resolvable = (plan?.rejected ?? []).flatMap(({ placeId, named }) =>
    named !== null && ids.has(placeId) ? named : [],
  )

  if (!open) {
    return null
  }

  return (
    <FlowPanel
      label="Importar de Google Takeout"
      title={review.rows === null ? 'Importar de Google Takeout' : 'Revisar antes de guardar'}
      onClose={() => {
        onOpenChange(false)
      }}
    >
      <SavedNotice count={review.savedCount} />

      {!review.searching && unrecognised.length > 0 && (
        <div
          role="alert"
          className="shrink-0 space-y-2 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <p>
            Google no ha reconocido el identificador de{' '}
            {unrecognised.length === 1 ? '1 sitio' : `${String(unrecognised.length)} sitios`}.
            {resolvable.length > 0 &&
              ' Se pueden resolver por su nombre, con sus etiquetas y notas. Lo demás se queda aquí.'}
          </p>
          {resolvable.length > 0 && (
            <button
              type="button"
              onClick={() => {
                review.remove(new Set(unrecognised.map((row) => row.id)))
                onResolveByName(resolvable)
              }}
              className="font-semibold underline"
            >
              Buscar {resolvable.length} por su nombre
            </button>
          )}
        </div>
      )}

      {review.rows !== null ? (
        <ImportReviewStep
          {...review.reviewProps}
          rows={review.rows}
          area={null}
          onDiscardAll={review.discard}
          onSave={() => {
            void review.save()
          }}
        />
      ) : data !== null ? (
        <TakeoutPreviewStep
          data={data}
          selected={selected}
          onSelectedChange={setSelected}
          plan={plan}
          canLookup={online && fetchCandidate !== null && !review.searching}
          onContinue={start}
          onResolveByName={onResolveByName}
          onReset={() => {
            setData(null)
          }}
        />
      ) : (
        <TakeoutFileStep
          reading={reading}
          error={error}
          onFiles={(files) => {
            void read(files)
          }}
        />
      )}
    </FlowPanel>
  )
}
