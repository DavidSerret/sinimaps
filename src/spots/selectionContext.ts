/**
 * Estado de seleccion compartido entre el mapa y la lista: contrato y hook.
 *
 * Vive en un unico sitio a proposito. Si cada componente guardase su copia
 * habria que sincronizarlas y acabarian divergiendo: la lista resaltando un
 * spot y el mapa otro.
 *
 * La seleccion recuerda de DONDE vino, porque cada lado reacciona a la del
 * otro y no a la suya:
 *
 * - origen `list` -> el mapa vuela hasta el marcador.
 * - origen `map`  -> la lista resalta el elemento y hace scroll hasta el.
 *
 * Sin el origen, seleccionar desde el mapa provocaria un `panTo` que recentra
 * el mapa bajo el dedo del usuario justo despues de que haya pulsado.
 *
 * El componente proveedor vive aparte, en `SpotSelectionProvider.tsx`.
 */
import { createContext, useContext } from 'react'

import type { Uuid } from '../db/types'

export type SelectionOrigin = 'list' | 'map'

export interface Selection {
  spotId: Uuid
  origin: SelectionOrigin
  /**
   * Cambia en cada seleccion, incluso repitiendo el mismo spot.
   *
   * Permite que volver a pulsar un elemento ya seleccionado vuelva a volar
   * hasta el: sin esto, el efecto no se rendispararia porque el id no cambia.
   */
  nonce: number
}

export interface SpotSelectionValue {
  selection: Selection | null
  hoveredSpotId: Uuid | null
  selectFromList: (spotId: Uuid) => void
  selectFromMap: (spotId: Uuid) => void
  clearSelection: () => void
  setHoveredSpotId: (spotId: Uuid | null) => void
}

export const SpotSelectionContext = createContext<SpotSelectionValue | null>(null)

/** Siguiente estado tras seleccionar. Aparte para poder testearlo suelto. */
export function nextSelection(
  current: Selection | null,
  spotId: Uuid,
  origin: SelectionOrigin,
): Selection {
  return { spotId, origin, nonce: (current?.nonce ?? 0) + 1 }
}

export function useSpotSelection(): SpotSelectionValue {
  const value = useContext(SpotSelectionContext)
  if (value === null) {
    throw new Error('useSpotSelection debe usarse dentro de <SpotSelectionProvider>')
  }
  return value
}
