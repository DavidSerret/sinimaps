/**
 * El conjunto de spots que se ve, compartido por el mapa y la lista.
 *
 * Es un contexto y no dos llamadas sueltas a `useSpots(filtros)` por un motivo
 * concreto: el requisito es que no pueda haber un marcador visible que no este
 * en la lista ni al reves. Con dos consultas independientes eso depende de que
 * ambas resuelvan a la vez, y en una base local eso es casi siempre cierto,
 * "casi" incluido. Con una sola consulta compartida es cierto por construccion,
 * y ademas se ejecuta una vez en lugar de dos.
 *
 * El componente proveedor vive aparte, en `FilteredSpotsProvider.tsx`.
 */
import { createContext, useContext } from 'react'

import type { Spot } from '../db/types'
import type { SpotFiltersController } from './useSpotFilters'

export interface FilteredSpotsValue {
  /** Spots que pasan el filtro. `undefined` mientras carga la consulta. */
  spots: Spot[] | undefined
  /** Cuantos spots hay en total, sin filtrar. Alimenta "12 de 47". */
  total: number | undefined
  /** Etiquetas realmente usadas en mis spots, para poblar el selector. */
  availableTags: string[]
  filters: SpotFiltersController
}

export const FilteredSpotsContext = createContext<FilteredSpotsValue | null>(null)

export function useFilteredSpots(): FilteredSpotsValue {
  const value = useContext(FilteredSpotsContext)
  if (value === null) {
    throw new Error('useFilteredSpots debe usarse dentro de <FilteredSpotsProvider>')
  }
  return value
}

/** Etiquetas unicas de un conjunto de spots, en orden alfabetico. */
export function collectTags(spots: readonly Spot[]): string[] {
  const tags = new Set<string>()
  for (const spot of spots) {
    for (const tag of spot.tags) {
      tags.add(tag)
    }
  }
  return [...tags].sort((a, b) => a.localeCompare(b, 'es'))
}
