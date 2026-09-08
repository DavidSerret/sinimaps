/**
 * Persistencia del encuadre del mapa en localStorage.
 *
 * Es una comodidad por dispositivo, no dato de dominio: no vive en IndexedDB
 * ni se sincroniza. Toda lectura y escritura va en try/catch porque el acceso
 * a localStorage lanza en modo privado y con las cookies bloqueadas.
 */

export interface Viewport {
  center: { lat: number; lng: number }
  zoom: number
}

/** Encuadre por defecto la primera vez: Kuala Lumpur. */
export const DEFAULT_VIEWPORT: Viewport = {
  center: { lat: 3.139, lng: 101.6869 },
  zoom: 12,
}

const STORAGE_KEY = 'sinimaps.map.viewport'

function isValidViewport(value: unknown): value is Viewport {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const { center, zoom } = value as { center?: unknown; zoom?: unknown }

  if (typeof zoom !== 'number' || !Number.isFinite(zoom) || zoom < 0 || zoom > 25) {
    return false
  }

  if (typeof center !== 'object' || center === null) {
    return false
  }

  const { lat, lng } = center as { lat?: unknown; lng?: unknown }

  return (
    typeof lat === 'number' &&
    Number.isFinite(lat) &&
    lat >= -90 &&
    lat <= 90 &&
    typeof lng === 'number' &&
    Number.isFinite(lng) &&
    lng >= -180 &&
    lng <= 180
  )
}

/**
 * Devuelve el ultimo encuadre guardado, o Kuala Lumpur si no hay ninguno.
 *
 * Un valor corrupto o de una version anterior se descarta en silencio: es
 * preferible abrir en KL que reventar el arranque de la app.
 */
export function readViewport(): Viewport {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === null) {
      return DEFAULT_VIEWPORT
    }

    const parsed: unknown = JSON.parse(raw)
    return isValidViewport(parsed) ? parsed : DEFAULT_VIEWPORT
  } catch {
    return DEFAULT_VIEWPORT
  }
}

export function writeViewport(viewport: Viewport): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(viewport))
  } catch {
    // Sin persistencia del encuadre se puede seguir usando la app.
  }
}
