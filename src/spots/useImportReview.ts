/**
 * El estado de una importacion en revision: consultar, corregir y guardar.
 *
 * Lo comparten el importador por pegado y el de Takeout, que solo difieren en
 * como se encuentra cada sitio. Nada llega a la base hasta `save`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useSpots } from '../db/hooks'
import type { CreateSpotInput } from '../db/repositories/spots'
import { createSpots } from '../db/repositories/spots'
import type { PlaceCandidate } from '../places/client'
import type { BulkCategory, ImportRow } from './importList'
import {
  needsAttention,
  rowCategory,
  rowName,
  rowStatuses,
  searchRows,
  selectedCandidate,
} from './importList'
import { parseTags } from './tags'

export type RowLookup = (row: ImportRow) => Promise<PlaceCandidate[]>

export function useImportReview(open: boolean, pauseMs?: number) {
  const spots = useSpots()
  const [rows, setRows] = useState<ImportRow[] | null>(null)
  const [bulkCategory, setBulkCategory] = useState<BulkCategory>(null)
  const [rawTags, setRawTags] = useState('')
  const [searching, setSearching] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedCount, setSavedCount] = useState<number | null>(null)
  const controller = useRef<AbortController | null>(null)
  const lookup = useRef<RowLookup | null>(null)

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

  const changeRow = useCallback((rowId: string, changes: Partial<ImportRow>) => {
    setRows(
      (current) =>
        current && current.map((row) => (row.id === rowId ? { ...row, ...changes } : row)),
    )
  }, [])

  const run = async (pending: readonly ImportRow[]) => {
    const find = lookup.current
    if (find === null) {
      return
    }

    controller.current = new AbortController()
    setSearching(true)
    setError(null)

    const stoppedBy = await searchRows(pending, find, {
      signal: controller.current.signal,
      onResult: changeRow,
      ...(pauseMs === undefined ? {} : { pauseMs }),
    })

    setSearching(false)
    if (stoppedBy !== null) {
      setError(`${stoppedBy.message} Lo que ya se había encontrado sigue aquí.`)
    }
  }

  const start = (next: ImportRow[], find: RowLookup) => {
    lookup.current = find
    setSavedCount(null)
    setRows(next)
    void run(next)
  }

  const resume = () => {
    void run((rows ?? []).filter((row) => row.search !== 'done'))
  }

  const stop = () => {
    controller.current?.abort()
  }

  /** Cambia algunas filas, por id, y las vuelve a buscar sin tocar las demas. */
  const searchAgain = (next: readonly ImportRow[]) => {
    const byId = new Map(next.map((row) => [row.id, row]))
    setRows((current) => current && current.map((row) => byId.get(row.id) ?? row))
    void run(next)
  }

  const discard = () => {
    stop()
    setRows(null)
    setError(null)
  }

  /**
   * Guarda las confirmadas. Las que sigan abiertas se quedan en pantalla.
   *
   * @param onFinished recibe, cuando ya no queda nada abierto, las filas que
   * Google no encontro.
   * @returns las filas que se han guardado.
   */
  const save = async (
    onFinished: (missing: ImportRow[]) => void = () => undefined,
  ): Promise<ImportRow[]> => {
    if (rows === null || savedPlaceIds === undefined) {
      return []
    }

    const statuses = rowStatuses(rows, savedPlaceIds)
    const commonTags = parseTags(rawTags)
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
          tags: [...row.tags, ...commonTags],
          notes: row.notes,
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
        setRows(rows.filter((row) => isOpen(row) || isMissing(row)))
      } else {
        setRows(null)
        onFinished(rows.filter(isMissing))
      }
      return rows.filter((row) => statuses.get(row.id) === 'confirmed')
    } catch (cause) {
      console.error('No se ha podido guardar la importacion:', cause)
      setError('No se ha podido guardar. No se ha añadido ningún spot.')
      return []
    } finally {
      setSaving(false)
    }
  }

  return {
    rows,
    savedPlaceIds,
    savedCount,
    searching,
    start,
    discard,
    searchAgain,
    save,
    /** Lo que `ImportReviewStep` necesita tal cual. */
    reviewProps: {
      savedPlaceIds,
      bulkCategory,
      onBulkCategoryChange: setBulkCategory,
      rawTags,
      onRawTagsChange: setRawTags,
      searching,
      saving,
      error,
      onRowChange: changeRow,
      onStop: stop,
      onResume: resume,
    },
  }
}
