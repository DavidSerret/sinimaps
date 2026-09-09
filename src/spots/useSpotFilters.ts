/**
 * Los filtros, leidos y escritos en la URL.
 *
 * La URL es la unica fuente de verdad: no hay copia en estado de React que
 * pueda desincronizarse. Recargar conserva el filtro, y el enlace se puede
 * guardar o mandarse a uno mismo.
 *
 * Se escribe con `replace` y no `push`: teclear en el buscador generaria una
 * entrada de historial por letra y el boton de atras del movil se volveria
 * inutil.
 */
import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

import { useCategories } from '../db/hooks'
import type { SpotFiltersState, VisitedFilter } from './filters'
import { EMPTY_FILTERS, filtersToParams, hasActiveFilters, parseFilters } from './filters'

export interface SpotFiltersController {
  filters: SpotFiltersState
  /** `true` si hay algo que limpiar. */
  active: boolean
  toggleCategory: (categoryId: string) => void
  toggleTag: (tag: string) => void
  setVisited: (visited: VisitedFilter) => void
  setSearch: (search: string) => void
  clearAll: () => void
}

function toggle(values: readonly string[], value: string): string[] {
  return values.includes(value) ? values.filter((current) => current !== value) : [...values, value]
}

export function useSpotFilters(): SpotFiltersController {
  const [searchParams, setSearchParams] = useSearchParams()
  const categories = useCategories()

  // Mientras las categorias no han cargado no se valida nada: descartarlas
  // ahora borraria un filtro legitimo recien llegado de la URL.
  const knownCategoryIds = useMemo(
    () =>
      categories === undefined ? undefined : new Set(categories.map((category) => category.id)),
    [categories],
  )

  const filters = useMemo(
    () => parseFilters(searchParams, knownCategoryIds),
    [searchParams, knownCategoryIds],
  )

  const apply = useCallback(
    (next: SpotFiltersState) => {
      setSearchParams(filtersToParams(next), { replace: true })
    },
    [setSearchParams],
  )

  const toggleCategory = useCallback(
    (categoryId: string) => {
      apply({ ...filters, categoryIds: toggle(filters.categoryIds, categoryId) })
    },
    [apply, filters],
  )

  const toggleTag = useCallback(
    (tag: string) => {
      apply({ ...filters, tags: toggle(filters.tags, tag) })
    },
    [apply, filters],
  )

  const setVisited = useCallback(
    (visited: VisitedFilter) => {
      apply({ ...filters, visited })
    },
    [apply, filters],
  )

  const setSearch = useCallback(
    (search: string) => {
      apply({ ...filters, search })
    },
    [apply, filters],
  )

  const clearAll = useCallback(() => {
    apply(EMPTY_FILTERS)
  }, [apply])

  return {
    filters,
    active: hasActiveFilters(filters),
    toggleCategory,
    toggleTag,
    setVisited,
    setSearch,
    clearAll,
  }
}
