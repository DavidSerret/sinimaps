/** Que se puede sacar del enlace a Google Maps que trae cada entrada de Takeout. */

import type { LatLng } from '../lib/geo'

/** Enlaces cortos de Google Maps: son de Maps, pero no dicen a que sitio van. */
const SHORT_HOSTS = new Set(['maps.app.goo.gl', 'goo.gl'])

const GOOGLE_HOST = /^(?:[\w-]+\.)*google\.[a-z]{2,3}(?:\.[a-z]{2})?$/u

/** `0x31cc...:0xa4d1...`, el identificador interno de Maps. */
const FEATURE_ID = /(0x[0-9a-f]{1,16}):(0x[0-9a-f]{1,16})(?![0-9a-f])/iu

const EXPLICIT_PLACE_ID = /(?:query_place_id=|place_id[:=])([\w-]{20,})/u

/** `!3d3.139!4d101.68`: la posicion del sitio. */
const EXACT_POINT = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/u

/** `/search/3.139,101.68` o `?q=3.139,101.68`. */
const TYPED_POINT =
  /(?:\/(?:search|place)\/|[?&](?:q|query|ll)=)(-?\d{1,2}\.\d+),[\s+]*(-?\d{1,3}\.\d+)/u

export function isMapsUrl(url: string): boolean {
  if (!URL.canParse(url)) {
    return false
  }
  const { hostname, pathname } = new URL(url)
  if (SHORT_HOSTS.has(hostname)) {
    return hostname !== 'goo.gl' || pathname.startsWith('/maps')
  }
  return (
    GOOGLE_HOST.test(hostname) && (hostname.startsWith('maps.') || pathname.startsWith('/maps'))
  )
}

/**
 * `place_id` equivalente a un identificador interno de Maps.
 *
 * Es el mismo dato con otra forma: un mensaje protobuf con las dos mitades como
 * enteros de 64 bits, en base64url. De ahi que tantos empiecen por "ChIJ", que
 * es la cabecera.
 *
 * DEPENDENCIA FRAGIL: Google no documenta esta equivalencia. Se comprobo a mano
 * contra Places y puede dejar de valer sin aviso. Por eso el resultado nunca se
 * da por bueno sin que Places lo confirme, y si no lo reconoce el sitio se
 * resuelve por su nombre. Ver "Takeout place ids rely on an undocumented
 * encoding" en DECISIONS.md.
 */
export function placeIdFromFeatureId(first: string, second: string): string {
  const bytes = new Uint8Array(20)
  const view = new DataView(bytes.buffer)
  bytes.set([0x0a, 0x12, 0x09])
  view.setBigUint64(3, BigInt(first), true)
  bytes[11] = 0x11
  view.setBigUint64(12, BigInt(second), true)

  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
}

/** `null` si el enlace no identifica un sitio, como los que solo llevan `cid`. */
export function placeIdFromUrl(url: string): string | null {
  let decoded = url
  try {
    decoded = decodeURIComponent(url)
  } catch {
    // Un "%" suelto en el nombre del sitio: vale el enlace tal cual.
  }

  const explicit = EXPLICIT_PLACE_ID.exec(decoded)?.[1]
  if (explicit !== undefined) {
    return explicit
  }

  const [, first, second] = FEATURE_ID.exec(decoded) ?? []
  if (first === undefined || second === undefined || BigInt(second) === 0n) {
    return null
  }
  return placeIdFromFeatureId(first, second)
}

/**
 * La posicion que lleve escrita el enlace, como en las chinchetas sueltas.
 *
 * El punto que sigue a una "@" no cuenta: es el centro de la vista, que puede
 * abarcar un pais entero.
 */
export function coordinatesFromUrl(url: string): LatLng | null {
  let decoded = url
  try {
    decoded = decodeURIComponent(url)
  } catch {
    // Como arriba: vale el enlace tal cual.
  }
  const [, lat, lng] = EXACT_POINT.exec(decoded) ?? TYPED_POINT.exec(decoded) ?? []
  return toPoint(Number(lat), Number(lng))
}

/** `null` si no es un punto real. Google escribe 0,0 cuando no sabe la posicion. */
export function toPoint(lat: unknown, lng: unknown): LatLng | null {
  if (typeof lat !== 'number' || typeof lng !== 'number') {
    return null
  }
  const valid = Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0)
  return valid ? { lat, lng } : null
}
