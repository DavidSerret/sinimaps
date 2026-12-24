/**
 * Unico punto de acceso a Google Places.
 *
 * Ningun componente llama a la API directamente: todo pasa por aqui. Asi la
 * gestion de session tokens queda en un solo sitio y el flujo de alta se puede
 * testear sustituyendo este modulo.
 *
 * RESTRICCION LEGAL (DECISIONS.md): de lo que devuelve Places, a la base de datos
 * solo van el `placeId` y las coordenadas. `googleName` y `primaryType` viajan
 * en memoria para pintarse en la UI y para preseleccionar categoria, y NUNCA
 * deben persistirse tal cual. Ver `ResolvedPlace`.
 *
 * SOBRE LA FACTURACION: el autocompletado se cobra por pulsacion salvo que se
 * agrupen las peticiones en una sesion. Un `AutocompleteSessionToken` une todas
 * las pulsaciones de una busqueda con el `fetchFields` final y Google las
 * factura como una sola sesion. Por eso el token lo posee la sesion y no se
 * reutiliza despues de resolver: reutilizarlo factura de mas y ademas Google lo
 * ignora.
 */

import type { LatLng, LatLngBox } from '../lib/geo'

/** Como ha fallado Places, para poder decirselo al usuario con precision. */
export type PlacesErrorKind =
  | 'offline'
  | 'network'
  | 'denied'
  | 'quota'
  /** Un identificador que fue bueno y ya no lleva a ningun sitio. */
  | 'notFound'
  /** Algo que Google ni siquiera acepta como identificador. */
  | 'invalidId'
  | 'unknown'

export class PlacesError extends Error {
  readonly kind: PlacesErrorKind

  constructor(kind: PlacesErrorKind, message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'PlacesError'
    this.kind = kind
  }
}

/** Fallos que afectarian igual a cualquier otra peticion: insistir solo gasta cuota. */
export function isServiceWideError(error: unknown): error is PlacesError {
  return (
    error instanceof PlacesError &&
    (error.kind === 'offline' ||
      error.kind === 'network' ||
      error.kind === 'denied' ||
      error.kind === 'quota')
  )
}

/** Una sugerencia del autocompletado, ya aplanada para la UI. */
export interface PlaceSuggestion {
  placeId: string
  /** Linea principal, normalmente el nombre del sitio. */
  primaryText: string
  /** Linea secundaria, normalmente la direccion. */
  secondaryText: string
}

/**
 * Un sitio ya resuelto.
 *
 * `googleName` es una SUGERENCIA que se muestra al usuario, no un valor a
 * guardar. Quien construya el spot debe tomar el nombre del formulario.
 */
export interface ResolvedPlace {
  placeId: string
  lat: number
  lng: number
  /** `displayName` de Google. Solo para mostrar; nunca se persiste solo. */
  googleName: string
  /** `primaryType` de Google. Solo para preseleccionar categoria. */
  primaryType: string | null
}

/**
 * Una coincidencia de la busqueda por texto. `address` ayuda a distinguirla de
 * las demas en pantalla y, como `googleName`, no se guarda.
 */
export interface PlaceCandidate extends ResolvedPlace {
  address: string
}

/**
 * Una sesion de busqueda: un token para todas las pulsaciones y el
 * `fetchFields` final.
 */
export interface PlacesSearchSession {
  /** Sugerencias para lo tecleado. Reutiliza el token de la sesion. */
  suggest: (input: string) => Promise<PlaceSuggestion[]>
  /** Resuelve el sitio elegido y consume el token. */
  resolve: (placeId: string) => Promise<ResolvedPlace>
}

/** Lo unico que se pide al resolver un sitio del autocompletado. Nada mas. */
const PLACE_FIELDS = ['id', 'location', 'displayName', 'primaryType'] as const

/**
 * Campos de la ficha de detalle.
 *
 * NADA DE ESTO SE PERSISTE, con una unica excepcion: `location`, que alimenta
 * el refresco de coordenadas caducadas (ver `refreshCoordinatesIfStale` en
 * `src/db/repositories/spots.ts`). El resto vive en memoria mientras la ficha
 * esta abierta y desaparece al cerrarla.
 *
 * Sobre las dos adiciones a la lista original:
 *
 * - `location` es obligatorio para poder refrescar lat/lng a los 30 dias.
 * - `utcOffsetMinutes` hace falta porque los horarios llegan en la zona del
 *   sitio: sin el, "abierto ahora" miente en cuanto planificas desde otro huso.
 *
 * Ninguna sube el tramo de facturacion: `rating` y `userRatingCount` ya colocan
 * la llamada en el tramo mas caro.
 */
const DETAIL_FIELDS = [
  'displayName',
  'formattedAddress',
  'regularOpeningHours',
  'rating',
  'userRatingCount',
  'photos',
  'attributions',
  'utcOffsetMinutes',
  'location',
] as const

/**
 * Lo que pide el barrido de coordenadas caducadas. No anadir nada: estos dos
 * campos se facturan en un tramo mas barato que los de la ficha.
 */
const LOCATION_FIELDS = ['id', 'location'] as const

/** Lo justo para reconocer un sitio en la revision de una lista importada. */
const CANDIDATE_FIELDS = [
  'id',
  'displayName',
  'formattedAddress',
  'location',
  'primaryType',
] as const

/**
 * Coincidencias que se piden por linea. No abarata nada pedir menos, pero
 * elegir entre veinte no es una revision.
 */
const MAX_CANDIDATES = 5

/** Ancho de las miniaturas de la galeria. */
export const PHOTO_THUMBNAIL_WIDTH = 400

/** Ancho al ampliar una foto. */
export const PHOTO_FULL_WIDTH = 1200

/**
 * Cuantas fotos se muestran como maximo.
 *
 * Cada foto que se llega a pintar es una peticion facturada aparte, asi que el
 * limite es una decision de coste, no de diseno visual.
 */
export const MAX_PHOTOS = 3

/** Un tramo horario, con los minutos desde medianoche en hora LOCAL DEL SITIO. */
export interface OpeningPeriod {
  /** Dia de apertura, 0 = domingo. */
  openDay: number
  openMinutes: number
  /** `null` si el sitio no cierra (abierto 24 h). */
  closeDay: number | null
  closeMinutes: number | null
}

export interface PlacePhoto {
  /** URL de la miniatura. Solo para pintarla ahora; jamas se guarda. */
  thumbnailUri: string
  /** URL a mayor tamano, para la vista ampliada. */
  fullUri: string
  /** Autores de la foto. Google exige mostrarlos junto a la imagen. */
  authors: { name: string; uri: string | null }[]
}

export interface PlaceAttribution {
  provider: string
  providerUri: string | null
}

/**
 * La ficha de Google, ya normalizada a tipos propios.
 *
 * Se normaliza a proposito: asi ningun objeto `Place` de Google circula por la
 * UI, y queda a la vista que lo unico que sale de aqui son datos de pintar.
 */
export interface PlaceDetails {
  placeId: string
  displayName: string | null
  formattedAddress: string | null
  /** Horario semanal ya localizado por Google. */
  weekdayDescriptions: string[]
  periods: OpeningPeriod[]
  /** Desfase del sitio respecto a UTC, en minutos. */
  utcOffsetMinutes: number | null
  rating: number | null
  userRatingCount: number | null
  photos: PlacePhoto[]
  attributions: PlaceAttribution[]
  /** Coordenadas frescas. El unico campo de aqui que puede persistirse. */
  location: { lat: number; lng: number } | null
}

function classify(error: unknown): PlacesError {
  if (error instanceof PlacesError) {
    return error
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return new PlacesError(
      'offline',
      'No hay conexion a internet. Conectate y vuelve a intentarlo.',
      { cause: error },
    )
  }

  const raw = error instanceof Error ? error.message : String(error)
  const message = raw.toLowerCase()

  // Google no expone codigos de error estables en el JS API, asi que hay que
  // mirar el mensaje. Es fragil por diseno: ante la duda cae en 'unknown', que
  // muestra el texto original en vez de inventarse una causa.
  if (
    message.includes('denied') ||
    message.includes('not authorized') ||
    message.includes('apinotactivated')
  ) {
    return new PlacesError(
      'denied',
      'La clave de API no tiene permiso para usar Places. Revisa que "Places API (New)" este habilitada y que las restricciones de la clave incluyan este dominio.',
      { cause: error },
    )
  }

  if (
    message.includes('quota') ||
    message.includes('over_query_limit') ||
    message.includes('resource_exhausted')
  ) {
    return new PlacesError(
      'quota',
      'Se ha agotado la cuota de Places. Revisa los limites diarios en Google Cloud.',
      { cause: error },
    )
  }

  if (
    message.includes('not_found') ||
    message.includes('not found') ||
    message.includes('no longer valid')
  ) {
    return new PlacesError('notFound', 'Google ya no encuentra ese sitio.', { cause: error })
  }

  // Aparte de `notFound`: no dice nada de si el sitio existe.
  if (message.includes('invalid_argument') && message.includes('place id')) {
    return new PlacesError('invalidId', 'Google no acepta el identificador de ese sitio.', {
      cause: error,
    })
  }

  if (message.includes('network') || message.includes('failed to fetch')) {
    return new PlacesError(
      'network',
      'No se ha podido contactar con Google. Revisa tu conexion e intentalo de nuevo.',
      { cause: error },
    )
  }

  return new PlacesError('unknown', `Places ha devuelto un error: ${raw}`, { cause: error })
}

/**
 * Crea una sesion de busqueda con su propio token.
 *
 * Hay que crear una nueva por cada busqueda que empieza. Tras `resolve` la
 * sesion queda gastada y no debe reutilizarse.
 */
export function createSearchSession(places: google.maps.PlacesLibrary): PlacesSearchSession {
  const token = new places.AutocompleteSessionToken()

  // `toPlace()` arrastra el token de la peticion que produjo la prediccion, asi
  // que hay que conservar el objeto original, no solo su placeId.
  const predictions = new Map<string, google.maps.places.PlacePrediction>()

  async function suggest(input: string): Promise<PlaceSuggestion[]> {
    const trimmed = input.trim()
    if (trimmed === '') {
      return []
    }

    try {
      const { suggestions } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: token,
      })

      const results: PlaceSuggestion[] = []
      for (const suggestion of suggestions) {
        const prediction = suggestion.placePrediction
        if (prediction === null) {
          continue
        }

        predictions.set(prediction.placeId, prediction)
        results.push({
          placeId: prediction.placeId,
          primaryText: prediction.mainText?.text ?? prediction.text.text,
          secondaryText: prediction.secondaryText?.text ?? '',
        })
      }

      return results
    } catch (error) {
      throw classify(error)
    }
  }

  async function resolve(placeId: string): Promise<ResolvedPlace> {
    const prediction = predictions.get(placeId)
    if (prediction === undefined) {
      throw new PlacesError('notFound', 'Esa sugerencia ya no esta disponible. Busca de nuevo.')
    }

    try {
      // Este es el momento en que Google cierra y factura la sesion.
      const { place } = await prediction.toPlace().fetchFields({ fields: [...PLACE_FIELDS] })

      const location = place.location
      if (location === null || location === undefined) {
        throw new PlacesError('notFound', 'Google no ha devuelto coordenadas para ese sitio.')
      }

      return {
        placeId: place.id,
        lat: location.lat(),
        lng: location.lng(),
        googleName: place.displayName ?? '',
        primaryType: place.primaryType ?? null,
      }
    } catch (error) {
      throw classify(error)
    }
  }

  return { suggest, resolve }
}

/**
 * Pide solo las coordenadas de un sitio, para refrescar las caducadas.
 *
 * Lanza `PlacesError` con `notFound` unicamente si Google dice que el sitio no
 * existe. Una respuesta sin coordenadas es otra cosa y no debe confundirse.
 */
export async function fetchPlaceLocation(
  places: google.maps.PlacesLibrary,
  placeId: string,
): Promise<{ lat: number; lng: number }> {
  try {
    const requested = new places.Place({ id: placeId })
    const { place } = await requested.fetchFields({ fields: [...LOCATION_FIELDS] })

    const location = place.location
    if (location === null || location === undefined) {
      throw new PlacesError('unknown', 'Google no ha devuelto coordenadas para ese sitio.')
    }

    return { lat: location.lat(), lng: location.lng() }
  } catch (error) {
    throw classify(error)
  }
}

/** La zona preferida: un rectangulo, o los alrededores de un punto (radio en metros). */
export type SearchBias = LatLngBox | { center: LatLng; radius: number }

/**
 * Para no preferir ninguna zona: un punto donde no hay nada que encontrar.
 *
 * Google no ofrece otra forma. Sin sesgo usa la posicion de la IP, y rechaza los
 * rectangulos de mas de 180 grados. Comprobado a mano: ver DECISIONS.md.
 */
export const NO_PREFERRED_AREA: SearchBias = { center: { lat: -90, lng: 0 }, radius: 0 }

/**
 * Busca un sitio por su nombre, dando preferencia a la zona indicada.
 *
 * Es un sesgo y no un limite: un sitio muy conocido puede aparecer aunque este
 * fuera. Es obligatorio porque, si se omite, Google usa la posicion de la IP: para
 * no preferir ninguna zona hay que pasar `NO_PREFERRED_AREA`.
 *
 * Cada llamada se factura entera, en un tramo mas caro que el del
 * autocompletado, asi que solo debe usarse a peticion expresa del usuario.
 */
export async function searchPlacesByText(
  places: google.maps.PlacesLibrary,
  query: string,
  bias: SearchBias,
): Promise<PlaceCandidate[]> {
  try {
    const { places: found } = await places.Place.searchByText({
      textQuery: query,
      fields: [...CANDIDATE_FIELDS],
      locationBias: bias,
      maxResultCount: MAX_CANDIDATES,
    })

    return found.map(toCandidate).filter((candidate) => candidate !== null)
  } catch (error) {
    throw classify(error)
  }
}

/** `null` si no tiene posicion: ni se puede guardar ni situar en el mapa. */
function toCandidate(place: google.maps.places.Place): PlaceCandidate | null {
  const location = place.location
  if (location === null || location === undefined) {
    return null
  }
  return {
    placeId: place.id,
    lat: location.lat(),
    lng: location.lng(),
    googleName: place.displayName ?? '',
    primaryType: place.primaryType ?? null,
    address: place.formattedAddress ?? '',
  }
}

/**
 * Pide un sitio del que ya se conoce el `placeId`, para revisarlo antes de
 * guardarlo. Lanza `notFound` o `invalidId` si Google no lo reconoce.
 */
export async function fetchPlaceCandidate(
  places: google.maps.PlacesLibrary,
  placeId: string,
): Promise<PlaceCandidate> {
  try {
    const requested = new places.Place({ id: placeId })
    const { place } = await requested.fetchFields({ fields: [...CANDIDATE_FIELDS] })

    const candidate = toCandidate(place)
    if (candidate === null) {
      throw new PlacesError('unknown', 'Google no ha devuelto coordenadas para ese sitio.')
    }
    return candidate
  } catch (error) {
    throw classify(error)
  }
}

/** Convierte un punto de apertura de Google a minutos desde medianoche. */
function toMinutes(point: google.maps.places.OpeningHoursPoint): number {
  return point.hour * 60 + point.minute
}

/**
 * Pide la ficha de un sitio a Place Details.
 *
 * SIN SESSION TOKEN, y no es un descuido: el token del autocompletado se
 * consume al resolver el sitio y reutilizarlo factura de mas, ademas de que
 * Google lo ignora. Esta es una consulta suelta, no la cola de una busqueda.
 *
 * Lo que devuelve NO PUEDE PERSISTIRSE, salvo `location`. Ver `DETAIL_FIELDS`.
 */
export async function fetchPlaceDetails(
  places: google.maps.PlacesLibrary,
  placeId: string,
): Promise<PlaceDetails> {
  try {
    const requested = new places.Place({ id: placeId })
    const { place } = await requested.fetchFields({ fields: [...DETAIL_FIELDS] })

    const hours = place.regularOpeningHours
    const periods: OpeningPeriod[] = (hours?.periods ?? []).map((period) => ({
      openDay: period.open.day,
      openMinutes: toMinutes(period.open),
      closeDay: period.close?.day ?? null,
      closeMinutes:
        period.close === null || period.close === undefined ? null : toMinutes(period.close),
    }))

    // `getURI` no descarga nada: solo compone la URL. La imagen se pide cuando
    // el navegador pinta el <img>, y por eso la galeria va con carga diferida.
    const photos: PlacePhoto[] = (place.photos ?? []).slice(0, MAX_PHOTOS).map((photo) => ({
      thumbnailUri: photo.getURI({ maxWidth: PHOTO_THUMBNAIL_WIDTH }),
      fullUri: photo.getURI({ maxWidth: PHOTO_FULL_WIDTH }),
      authors: photo.authorAttributions.map((author) => ({
        name: author.displayName,
        uri: author.uri,
      })),
    }))

    const attributions: PlaceAttribution[] = (place.attributions ?? [])
      .filter((attribution) => attribution.provider !== null)
      .map((attribution) => ({
        provider: attribution.provider ?? '',
        providerUri: attribution.providerURI,
      }))

    const location = place.location

    return {
      placeId,
      displayName: place.displayName ?? null,
      formattedAddress: place.formattedAddress ?? null,
      weekdayDescriptions: hours?.weekdayDescriptions ?? [],
      periods,
      utcOffsetMinutes: place.utcOffsetMinutes ?? null,
      rating: place.rating ?? null,
      userRatingCount: place.userRatingCount ?? null,
      photos,
      attributions,
      location:
        location === null || location === undefined
          ? null
          : { lat: location.lat(), lng: location.lng() },
    }
  } catch (error) {
    throw classify(error)
  }
}
