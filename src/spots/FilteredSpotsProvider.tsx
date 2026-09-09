/**
 * Resuelve una sola vez el conjunto filtrado y lo reparte.
 *
 * AQUI NO SE LLAMA A PLACES. Filtrar, buscar y contar se resuelve todo contra
 * IndexedDB con `listSpots`, que ya acepta estos filtros desde el paso 2.
 */
import type { ReactNode } from 'react'
import { useEffect, useMemo } from 'react'

import { useSpots } from '../db/hooks'
import { useDebouncedValue } from '../lib/useDebouncedValue'
import type { FilteredSpotsValue } from './filteredSpotsContext'
import { FilteredSpotsContext, collectTags } from './filteredSpotsContext'
import { toListSpotsFilters } from './filters'
import { useSpotSelection } from './selectionContext'
import { useSpotFilters } from './useSpotFilters'

/** Espera antes de reconsultar por el texto tecleado. */
const SEARCH_DEBOUNCE_MS = 200

export function FilteredSpotsProvider({ children }: { children: ReactNode }) {
  const filters = useSpotFilters()
  const { selection, clearSelection } = useSpotSelection()

  // Solo el texto se retrasa. Las categorias y el estado se cambian con clics
  // sueltos, que no producen la rafaga de consultas que si produce teclear.
  const debouncedSearch = useDebouncedValue(filters.filters.search, SEARCH_DEBOUNCE_MS)

  const listFilters = useMemo(
    () => toListSpotsFilters({ ...filters.filters, search: debouncedSearch }),
    [filters.filters, debouncedSearch],
  )

  const spots = useSpots(listFilters)
  const allSpots = useSpots()

  const availableTags = useMemo(() => collectTags(allSpots ?? []), [allSpots])

  // Si el filtro deja fuera al spot seleccionado, se deselecciona: si no, la
  // ficha seguiria abierta sobre algo que ya no aparece ni en el mapa ni en la
  // lista, y cerrarla dejaria al usuario sin saber de donde salio.
  const selectedId = selection?.spotId ?? null
  const stillVisible =
    selectedId === null || spots === undefined || spots.some((spot) => spot.id === selectedId)

  useEffect(() => {
    if (!stillVisible) {
      clearSelection()
    }
  }, [stillVisible, clearSelection])

  const value = useMemo<FilteredSpotsValue>(
    () => ({
      spots,
      total: allSpots?.length,
      availableTags,
      filters,
    }),
    [spots, allSpots, availableTags, filters],
  )

  return <FilteredSpotsContext.Provider value={value}>{children}</FilteredSpotsContext.Provider>
}
