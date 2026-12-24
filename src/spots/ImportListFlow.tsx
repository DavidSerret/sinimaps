/**
 * Importar una lista pegada: pegar -> buscar -> revisar -> guardar.
 *
 * El estado vive aqui y no en el panel, de modo que cerrarlo no pierde ni la
 * lista ni los resultados, que ya se han pagado. Cerrar si detiene la busqueda.
 */
import { useState } from 'react'

import { useConnectivity } from '../connectivity/connectivityContext'
import type { SearchArea } from '../lib/geo'
import { useSearchArea } from '../map/useSearchArea'
import { useTextSearcher } from '../places/hooks'
import { FlowPanel } from './FlowPanel'
import { ImportPasteStep } from './ImportPasteStep'
import { ImportReviewStep } from './ImportReviewStep'
import { SavedNotice } from './SavedNotice'
import type { NamedPlace } from './importList'
import { createRow, lineKey, parseList } from './importList'
import { useImportReview } from './useImportReview'

interface ImportListFlowProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** El texto del cuadro: lo que aun no se ha buscado. */
  draft: string
  onDraftChange: (update: (current: string) => string) => void
  /** De que sitio de un fichero viene cada linea, por `lineKey`. */
  namedPlaces?: ReadonlyMap<string, NamedPlace>
}

const NO_PLACES: ReadonlyMap<string, NamedPlace> = new Map()

export function ImportListFlow({
  open,
  onOpenChange,
  draft,
  onDraftChange,
  namedPlaces = NO_PLACES,
}: ImportListFlowProps) {
  const { online } = useConnectivity()
  const search = useTextSearcher()
  const currentArea = useSearchArea()
  const review = useImportReview(open)
  // La zona con la que se busco, que no cambia aunque luego se mueva el mapa.
  const [area, setArea] = useState<SearchArea | null>(null)

  const start = (queries: string[], searchArea: SearchArea) => {
    if (search === null) {
      return
    }
    // En el cuadro queda solo lo que no cabe en esta tanda.
    onDraftChange((current) => parseList(current).overflow.join('\n'))
    setArea(searchArea)
    const rows = queries.map((query) => {
      const { tags = [], notes = '', fallback = null } = namedPlaces.get(lineKey(query)) ?? {}
      return { ...createRow(query), tags, notes, fallback }
    })
    review.start(rows, (row) => search(row.query, searchArea.bounds))
  }

  /** Devuelve lineas al cuadro, delante de lo que ya hubiera. */
  const putBack = (queries: string[]) => {
    onDraftChange((current) => [...queries, current].filter((line) => line !== '').join('\n'))
  }

  if (!open) {
    return null
  }

  return (
    <FlowPanel
      label="Importar lista"
      title={review.rows === null ? 'Importar lista' : 'Revisar antes de guardar'}
      onClose={() => {
        onOpenChange(false)
      }}
    >
      <SavedNotice count={review.savedCount} />

      {review.rows === null ? (
        <ImportPasteStep
          text={draft}
          onTextChange={(text) => {
            onDraftChange(() => text)
          }}
          area={currentArea}
          canSearch={online && search !== null && !review.searching}
          onContinue={start}
        />
      ) : (
        <ImportReviewStep
          {...review.reviewProps}
          rows={review.rows}
          area={area}
          onDiscardAll={() => {
            putBack((review.rows ?? []).map((row) => row.query))
            review.discard()
          }}
          onSave={() => {
            // Lo que Google no encontro vuelve al cuadro, por si basta con
            // escribirlo de otra forma.
            void review.save((missing) => {
              putBack(missing.map((row) => row.query))
            })
          }}
        />
      )}
    </FlowPanel>
  )
}
