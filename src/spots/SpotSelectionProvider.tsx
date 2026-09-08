/** Proveedor del estado de seleccion. El contrato vive en `selectionContext`. */
import type { ReactNode } from 'react'
import { useCallback, useMemo, useState } from 'react'

import type { Uuid } from '../db/types'
import type { Selection, SpotSelectionValue } from './selectionContext'
import { SpotSelectionContext, nextSelection } from './selectionContext'

export function SpotSelectionProvider({ children }: { children: ReactNode }) {
  const [selection, setSelection] = useState<Selection | null>(null)
  const [hoveredSpotId, setHoveredSpotId] = useState<Uuid | null>(null)

  const selectFromList = useCallback((spotId: Uuid) => {
    setSelection((current) => nextSelection(current, spotId, 'list'))
  }, [])

  const selectFromMap = useCallback((spotId: Uuid) => {
    setSelection((current) => nextSelection(current, spotId, 'map'))
  }, [])

  const clearSelection = useCallback(() => {
    setSelection(null)
  }, [])

  const value = useMemo<SpotSelectionValue>(
    () => ({
      selection,
      hoveredSpotId,
      selectFromList,
      selectFromMap,
      clearSelection,
      setHoveredSpotId,
    }),
    [selection, hoveredSpotId, selectFromList, selectFromMap, clearSelection],
  )

  return <SpotSelectionContext.Provider value={value}>{children}</SpotSelectionContext.Provider>
}
