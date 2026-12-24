/** Puente entre el APIProvider y el cliente de Places. */
import { useMapsLibrary } from '@vis.gl/react-google-maps'
import { useMemo } from 'react'

import type { LatLngBox } from '../lib/geo'
import type { PlaceCandidate, PlaceDetails, PlacesSearchSession } from './client'
import {
  createSearchSession,
  fetchPlaceCandidate,
  fetchPlaceDetails,
  fetchPlaceLocation,
  searchPlacesByText,
} from './client'
import type { FetchLocation } from './coordsSweep'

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

/**
 * Devuelve la funcion que pide la ficha de un sitio, o `null` mientras la
 * libreria `places` no ha terminado de cargar.
 *
 * Sin session token, a diferencia de la busqueda: es una consulta suelta.
 */
export function usePlaceDetailsFetcher(): ((placeId: string) => Promise<PlaceDetails>) | null {
  const places = useMapsLibrary('places')

  return useMemo(() => {
    if (places === null) {
      return null
    }
    return (placeId: string) => fetchPlaceDetails(places, placeId)
  }, [places])
}

/** Como `usePlaceDetailsFetcher`, pero pide solo las coordenadas. */
export function usePlaceLocationFetcher(): FetchLocation | null {
  const places = useMapsLibrary('places')

  return useMemo(() => {
    if (places === null) {
      return null
    }
    return (placeId: string) => fetchPlaceLocation(places, placeId)
  }, [places])
}

export type TextSearcher = (query: string, bias: LatLngBox) => Promise<PlaceCandidate[]>

/** Busqueda por texto, para importar listas. `null` mientras carga Places. */
export function useTextSearcher(): TextSearcher | null {
  const places = useMapsLibrary('places')

  return useMemo(() => {
    if (places === null) {
      return null
    }
    return (query: string, bias: LatLngBox) => searchPlacesByText(places, query, bias)
  }, [places])
}

/** Un sitio por su `placeId`, para la importacion de Takeout. */
export function usePlaceCandidateFetcher(): ((placeId: string) => Promise<PlaceCandidate>) | null {
  const places = useMapsLibrary('places')

  return useMemo(() => {
    if (places === null) {
      return null
    }
    return (placeId: string) => fetchPlaceCandidate(places, placeId)
  }, [places])
}
