/**
 * Importar una lista pegada: pegar -> buscar -> revisar -> guardar.
 *
 * El estado vive aqui y no en el panel, de modo que cerrarlo no pierde ni la
 * lista ni los resultados, que ya se han pagado. Cerrar si detiene la busqueda.
 */
import { X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useConnectivity } from '../connectivity/connectivityContext'
import { useSpots } from '../db/hooks'
import type { CreateSpotInput } from '../db/repositories/spots'
import { createSpots } from '../db/repositories/spots'
import type { SearchArea } from '../lib/geo'
import { useSearchArea } from '../map/useSearchArea'
import { useTextSearcher } from '../places/hooks'
import { ImportPasteStep } from './ImportPasteStep'
import { ImportReviewStep } from './ImportReviewStep'
import type { BulkCategory, ImportRow } from './importList'
import {
  createRow,
  needsAttention,
  parseList,
  rowCategory,
  rowName,
  rowStatuses,
  searchRows,
  selectedCandidate,
} from './importList'
import { parseTags } from './tags'

interface ImportListFlowProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Lo que se esta revisando, con la zona que se uso para buscarlo. */
interface Review {
  area: SearchArea
  rows: ImportRow[]
}

export function ImportListFlow({ open, onOpenChange }: ImportListFlowProps) {
  const { online } = useConnectivity()
  const search = useTextSearcher()
  const currentArea = useSearchArea()
  const spots = useSpots()

  const [text, setText] = useState('')
  const [review, setReview] = useState<Review | null>(null)
  const [bulkCategory, setBulkCategory] = useState<BulkCategory>(null)
  const [rawTags, setRawTags] = useState('')
  const [searching, setSearching] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedCount, setSavedCount] = useState<number | null>(null)
  const controller = useRef<AbortController | null>(null)

  const savedPlaceIds = useMemo(
    () => (spots === undefined ? undefined : new Set(spots.map((spot) => spot.googlePlaceId))),
    [spots],
  )

  useEffect(() => {
    if (!open) {
      controller.current?.abort()
    }
    return () => {
      controller.current?.abort()
    }
  }, [open])

  const changeRow = (rowId: string, changes: Partial<ImportRow>) => {
    setReview(
      (current) =>
        current && {
          ...current,
          rows: current.rows.map((row) => (row.id === rowId ? { ...row, ...changes } : row)),
        },
    )
  }

  const runSearch = async ({ area, rows }: Review) => {
    if (search === null) {
      return
    }

    controller.current = new AbortController()
    setSearching(true)
    setError(null)

    const stoppedBy = await searchRows(
      rows.filter((row) => row.search !== 'done'),
      (query) => search(query, area.bounds),
      { signal: controller.current.signal, onResult: changeRow },
    )

    setSearching(false)
    if (stoppedBy !== null) {
      setError(`${stoppedBy.message} Lo que ya se había encontrado sigue aquí.`)
    }
  }

  const start = (queries: string[], area: SearchArea) => {
    const next = { area, rows: queries.map(createRow) }
    setSavedCount(null)
    setReview(next)
    void runSearch(next)
  }

  const save = async ({ rows }: Review) => {
    if (savedPlaceIds === undefined) {
      return
    }

    const statuses = rowStatuses(rows, savedPlaceIds)
    const tags = parseTags(rawTags)
    const inputs: CreateSpotInput[] = []
    for (const row of rows) {
      const place = selectedCandidate(row)
      if (place !== undefined && statuses.get(row.id) === 'confirmed') {
        // De Google solo pasan el identificador y las coordenadas. El nombre es
        // el que se ha visto y aceptado en la revision.
        inputs.push({
          googlePlaceId: place.placeId,
          lat: place.lat,
          lng: place.lng,
          coordsFetchedAt: row.searchedAt,
          name: rowName(row).trim(),
          categoryId: rowCategory(row, bulkCategory),
          tags,
        })
      }
    }

    setSaving(true)
    setError(null)
    try {
      const created = await createSpots(inputs)
      setSavedCount(created.length)

      const isMissing = (row: ImportRow) => statuses.get(row.id) === 'notFound'
      const isOpen = (row: ImportRow) => needsAttention(statuses.get(row.id))
      if (rows.some(isOpen)) {
        const remaining = rows.filter((row) => isOpen(row) || isMissing(row))
        setReview((current) => current && { ...current, rows: remaining })
      } else {
        setReview(null)
        // Lo que Google no encontro vuelve al cuadro, por si basta con escribirlo
        // de otra forma, junto a lo que no cupo en esta tanda.
        const missing = rows.filter(isMissing).map((row) => row.query)
        setText([...missing, ...parseList(text).overflow].join('\n'))
      }
    } catch (cause) {
      console.error('No se ha podido guardar la importacion:', cause)
      setError('No se ha podido guardar. No se ha añadido ningún spot.')
    } finally {
      setSaving(false)
    }
  }

  if (!open) {
    return null
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Importar lista"
      className="absolute inset-x-0 bottom-0 z-30 flex max-h-[85dvh] flex-col rounded-t-2xl bg-white shadow-2xl sm:inset-y-0 sm:right-0 sm:left-auto sm:max-h-none sm:w-[28rem] sm:rounded-none sm:rounded-l-2xl"
    >
      <header className="flex items-center justify-between border-b border-slate-200 p-4">
        <h2 className="font-semibold text-slate-900">
          {review === null ? 'Importar lista' : 'Revisar antes de guardar'}
        </h2>
        <button
          type="button"
          onClick={() => {
            onOpenChange(false)
          }}
          aria-label="Cerrar"
          className="rounded-full p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
        >
          <X aria-hidden className="size-5" />
        </button>
      </header>

      {savedCount !== null && (
        <p role="status" className="bg-emerald-50 px-4 py-2 text-sm text-emerald-800">
          {savedCount === 1 ? '1 spot guardado.' : `${String(savedCount)} spots guardados.`}
        </p>
      )}

      {review === null ? (
        <ImportPasteStep
          text={text}
          onTextChange={setText}
          area={currentArea}
          canSearch={online && search !== null && !searching}
          onContinue={start}
        />
      ) : (
        <ImportReviewStep
          rows={review.rows}
          area={review.area}
          savedPlaceIds={savedPlaceIds}
          bulkCategory={bulkCategory}
          onBulkCategoryChange={setBulkCategory}
          rawTags={rawTags}
          onRawTagsChange={setRawTags}
          searching={searching}
          saving={saving}
          error={error}
          onRowChange={changeRow}
          onStop={() => {
            controller.current?.abort()
          }}
          onResume={() => {
            void runSearch(review)
          }}
          onDiscardAll={() => {
            controller.current?.abort()
            setReview(null)
            setError(null)
          }}
          onSave={() => {
            void save(review)
          }}
        />
      )}
    </div>
  )
}
