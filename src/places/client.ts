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

/** Como ha fallado Places, para poder decirselo al usuario con precision. */
export type PlacesErrorKind = 'offline' | 'network' | 'denied' | 'quota' | 'notFound' | 'unknown'

export class PlacesError extends Error {
  readonly kind: PlacesErrorKind

  constructor(kind: PlacesErrorKind, message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'PlacesError'
    this.kind = kind
  }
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
 * Una sesion de busqueda: un token para todas las pulsaciones y el
 * `fetchFields` final.
 */
export interface PlacesSearchSession {
  /** Sugerencias para lo tecleado. Reutiliza el token de la sesion. */
  suggest: (input: string) => Promise<PlaceSuggestion[]>
  /** Resuelve el sitio elegido y consume el token. */
  resolve: (placeId: string) => Promise<ResolvedPlace>
}

/** Lo unico que se pide a Place Details. Nada mas. */
const PLACE_FIELDS = ['id', 'location', 'displayName', 'primaryType'] as const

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

  if (message.includes('not_found') || message.includes('not found')) {
    return new PlacesError('notFound', 'Google ya no encuentra ese sitio.', { cause: error })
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
