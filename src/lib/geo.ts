/** Geometria minima sobre coordenadas, sin depender de la API de Google. */

export interface LatLng {
  lat: number
  lng: number
}

/** Un rectangulo. `west` puede ser mayor que `east` si cruza el antimeridiano. */
export interface LatLngBox {
  north: number
  south: number
  east: number
  west: number
}

/** El encuadre del mapa que sirve de referencia para buscar. */
export interface SearchArea {
  center: LatLng
  bounds: LatLngBox
}

const EARTH_RADIUS_KM = 6371
const KM_PER_DEGREE = (Math.PI * EARTH_RADIUS_KM) / 180

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180
}

/** Distancia en linea recta sobre la superficie, en kilometros. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const halfLat = Math.sin(toRadians(b.lat - a.lat) / 2)
  const halfLng = Math.sin(toRadians(b.lng - a.lng) / 2)
  const h = halfLat ** 2 + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * halfLng ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Ancho y alto aproximados de un rectangulo, en kilometros. */
export function boxSizeKm({ north, south, east, west }: LatLngBox): {
  width: number
  height: number
} {
  // Un ancho de cero grados solo se da cuando el mapa muestra el mundo entero.
  const lngSpan = (east - west + 360) % 360 || 360
  return {
    width: lngSpan * KM_PER_DEGREE * Math.cos(toRadians((north + south) / 2)),
    height: (north - south) * KM_PER_DEGREE,
  }
}

export function formatKm(km: number): string {
  if (km < 1) {
    return `${String(Math.round(km * 1000))} m`
  }
  return `${km.toLocaleString('es', { maximumFractionDigits: km < 10 ? 1 : 0 })} km`
}
