/**
 * Importar de Google Takeout: fichero -> resumen -> consultar -> revisar -> guardar.
 *
 * Como en el importador por pegado, el estado sobrevive a cerrar el panel y nada
 * se escribe hasta guardar.
 */
import { useMemo, useState } from 'react'

import { useConnectivity } from '../connectivity/connectivityContext'
import { NO_PREFERRED_AREA, PlacesError } from '../places/client'
import { usePlaceCandidateFetcher, useTextSearcher } from '../places/hooks'
import { FlowPanel } from '../spots/FlowPanel'
import { ImportReviewStep } from '../spots/ImportReviewStep'
import type { ImportRow } from '../spots/importList'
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

/** Metros alrededor del punto que traiga el fichero. Google admite hasta 50 000. */
const NEAR_RADIUS = 1000

interface TakeoutFlowProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function TakeoutFlow({ open, onOpenChange }: TakeoutFlowProps) {
  const { online } = useConnectivity()
  const fetchCandidate = usePlaceCandidateFetcher()
  const search = useTextSearcher()
  const review = useImportReview(open, PAUSE_MS)
  const { savedPlaceIds } = review

  const [reading, setReading] = useState<ReadingProgress | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<TakeoutData | null>(null)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set())

  const [resolved, setResolved] = useState<ReadonlySet<string>>(new Set())

  const plan = useMemo(
    () =>
      data === null || savedPlaceIds === undefined
        ? null
        : planImport(
            data.lists.filter((list) => selected.has(list.id)),
            savedPlaceIds,
            gone,
            resolved,
          ),
    [data, gone, resolved, savedPlaceIds, selected],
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
      setResolved(new Set())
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

  const start = (rows: ImportRow[]) => {
    if (fetchCandidate === null || search === null) {
      return
    }

    const findById = async (placeId: string) => {
      try {
        return [await fetchCandidate(placeId)]
      } catch (cause) {
        // No es un fallo que reintentar: el identificador no vale. El sitio pasa
        // a los que se resuelven por su nombre, aunque se descarte la revision.
        if (
          cause instanceof PlacesError &&
          (cause.kind === 'notFound' || cause.kind === 'invalidId')
        ) {
          setGone((current) => new Set([...current, placeId]))
          return []
        }
        throw cause
      }
    }

    // El encuadre del mapa no pinta nada aqui: las listas abarcan varios paises y
    // buscar cerca de lo que se este viendo daria sitios equivocados.
    const findByName = async ({ query, hint, near }: ImportRow) => {
      const bias = near === null ? NO_PREFERRED_AREA : { center: near, radius: NEAR_RADIUS }
      const found = hint === '' ? [] : await search(`${query}, ${hint}`, bias)
      return found.length > 0 ? found : search(query, bias)
    }

    review.start(rows, (row) =>
      row.fallback === null ? findById(row.placeId ?? '') : findByName(row),
    )
  }

  // Los de esta revision cuyo identificador no ha reconocido Google.
  const unrecognised = (review.rows ?? []).filter(
    (row) =>
      row.fallback === null &&
      row.search === 'done' &&
      row.candidates.length === 0 &&
      !row.discarded,
  )
  const resolvable = unrecognised.filter((row) => row.query !== '')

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
              ' Se pueden buscar por su nombre, con sus etiquetas y notas, y tendrás que confirmarlos uno a uno.'}
          </p>
          {resolvable.length > 0 && (
            <button
              type="button"
              disabled={!online}
              onClick={() => {
                review.searchAgain(
                  resolvable.map((row) => ({
                    ...row,
                    fallback: 'unrecognised',
                    search: 'waiting',
                  })),
                )
              }}
              className="font-semibold underline disabled:opacity-50"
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
            void review.save().then((saved) => {
              const byName = saved.filter((row) => row.fallback !== null).map((row) => row.id)
              setResolved((current) => new Set([...current, ...byName]))
            })
          }}
        />
      ) : data !== null ? (
        <TakeoutPreviewStep
          data={data}
          selected={selected}
          onSelectedChange={setSelected}
          plan={plan}
          canLookup={online && fetchCandidate !== null && search !== null && !review.searching}
          onContinue={() => {
            start(plan?.rows ?? [])
          }}
          onResolveByName={() => {
            start(plan?.named ?? [])
          }}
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
