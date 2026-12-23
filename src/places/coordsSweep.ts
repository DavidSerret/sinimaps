/**
 * Barrido de coordenadas caducadas.
 *
 * Los terminos de Google permiten guardar coordenadas 30 dias. Al abrir una
 * ficha ya se refrescan, pero un spot que no se abre nunca las conservaria sin
 * limite: este barrido cubre ese hueco al arrancar la app.
 *
 * Va de uno en uno y con pausa a proposito. No corre prisa, y una rafaga en
 * paralelo competiria con el mapa y se acercaria a los limites de la API.
 */
import {
  areCoordsStale,
  getSpotIncludingDeleted,
  listSpotsWithStaleCoords,
  markPlaceMissing,
  refreshCoordinatesIfStale,
} from '../db/repositories/spots'
import { PlacesError } from './client'

/** Pausa entre una peticion y la siguiente. */
const PAUSE_MS = 500

export type FetchLocation = (placeId: string) => Promise<{ lat: number; lng: number }>

export interface SweepOptions {
  signal?: AbortSignal
  pauseMs?: number
}

export interface SweepResult {
  refreshed: number
  missing: number
  /** Fallos sueltos. Se reintentan en el siguiente arranque. */
  failed: number
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

/** Fallos que afectarian igual a todos los demas: insistir solo gasta cuota. */
function affectsEveryPlace(error: PlacesError): boolean {
  return (
    error.kind === 'offline' ||
    error.kind === 'network' ||
    error.kind === 'denied' ||
    error.kind === 'quota'
  )
}

export async function sweepStaleCoords(
  fetchLocation: FetchLocation,
  { signal, pauseMs = PAUSE_MS }: SweepOptions = {},
): Promise<SweepResult> {
  const result: SweepResult = { refreshed: 0, missing: 0, failed: 0 }
  const stale = await listSpotsWithStaleCoords()
  let requested = false

  for (const { id } of stale) {
    if (requested) {
      await wait(pauseMs)
    }
    if (signal?.aborted === true) {
      break
    }

    // Se relee: durante las pausas la ficha puede haberlo refrescado ya.
    const spot = await getSpotIncludingDeleted(id)
    if (spot === undefined || !areCoordsStale(spot)) {
      continue
    }

    requested = true
    try {
      await refreshCoordinatesIfStale(spot, await fetchLocation(spot.googlePlaceId))
      result.refreshed += 1
    } catch (error) {
      if (error instanceof PlacesError && error.kind === 'notFound') {
        await markPlaceMissing(id)
        result.missing += 1
        continue
      }

      result.failed += 1
      if (error instanceof PlacesError && affectsEveryPlace(error)) {
        break
      }
    }
  }

  return result
}
