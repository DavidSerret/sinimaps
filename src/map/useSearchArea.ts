/** El encuadre actual del mapa, actualizado cada vez que se deja de mover. */
import { useMap } from '@vis.gl/react-google-maps'
import { useCallback, useMemo, useSyncExternalStore } from 'react'

import type { SearchArea } from '../lib/geo'

/** `null` mientras el mapa no haya cargado. */
export function useSearchArea(): SearchArea | null {
  const map = useMap()

  const subscribe = useCallback(
    (onChange: () => void) => {
      const listener = map?.addListener('idle', onChange)
      return () => {
        listener?.remove()
      }
    },
    [map],
  )

  // Serializado, para que React compare por valor y no por identidad.
  const snapshot = useSyncExternalStore(subscribe, () => {
    const bounds = map?.getBounds()
    const center = map?.getCenter()
    if (bounds === undefined || center === undefined) {
      return null
    }
    return JSON.stringify({ center: center.toJSON(), bounds: bounds.toJSON() })
  })

  return useMemo(
    () => (snapshot === null ? null : (JSON.parse(snapshot) as SearchArea)),
    [snapshot],
  )
}
