/**
 * Lanza el barrido de coordenadas al arrancar, en cuanto hay red y Places ha
 * cargado. No pinta nada. Si la conexion se corta y vuelve, sigue con lo que
 * quedase pendiente.
 */
import { useEffect } from 'react'

import { useConnectivity } from '../connectivity/connectivityContext'
import { useSync } from '../sync/syncContext'
import { sweepStaleCoords } from './coordsSweep'
import { usePlaceLocationFetcher } from './hooks'

export function CoordsSweeper() {
  const { online } = useConnectivity()
  const fetchLocation = usePlaceLocationFetcher()
  // Otro dispositivo puede haberlas refrescado ya: esperar ahorra peticiones.
  const { settled } = useSync()

  useEffect(() => {
    if (!online || !settled || fetchLocation === null) {
      return
    }

    const controller = new AbortController()
    sweepStaleCoords(fetchLocation, { signal: controller.signal }).catch((cause: unknown) => {
      console.error('No se han podido refrescar las coordenadas caducadas:', cause)
    })

    return () => {
      controller.abort()
    }
  }, [online, settled, fetchLocation])

  return null
}
