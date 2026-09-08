/** Puente entre el APIProvider y el cliente de Places. */
import { useMapsLibrary } from '@vis.gl/react-google-maps'
import { useMemo } from 'react'

import type { PlacesSearchSession } from './client'
import { createSearchSession } from './client'

/**
 * Devuelve una fabrica de sesiones de busqueda, o `null` mientras la libreria
 * `places` no ha terminado de cargar.
 *
 * Es una fabrica y no una sesion porque cada busqueda necesita su propio
 * session token: reutilizar uno ya consumido factura de mas.
 */
export function useSearchSessionFactory(): (() => PlacesSearchSession) | null {
  const places = useMapsLibrary('places')

  return useMemo(() => {
    if (places === null) {
      return null
    }
    return () => createSearchSession(places)
  }, [places])
}
