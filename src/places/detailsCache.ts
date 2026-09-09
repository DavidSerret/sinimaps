/**
 * Cache de fichas de Google, EXCLUSIVAMENTE EN MEMORIA.
 *
 * Existe para que abrir y cerrar la misma ficha tres veces no facture tres
 * llamadas a Place Details.
 *
 * NO MIGRAR ESTO A DISCO. Ni a localStorage, ni a sessionStorage, ni a
 * IndexedDB, ni a la cache de un service worker. Es un `Map` de modulo, de modo
 * que muere al recargar la pagina, y eso es precisamente el requisito: los
 * terminos de Google Maps Platform no permiten cachear el contenido de Place
 * Details entre sesiones. La unica excepcion en toda la app son las
 * coordenadas, que tienen permiso explicito de 30 dias y por eso se guardan en
 * Dexie desde `refreshCoordinatesIfStale`, no desde aqui.
 *
 * Si alguna vez esto parece lento y apetece persistirlo "solo un rato", esa es
 * exactamente la linea que no se cruza.
 */
import type { PlaceDetails } from './client'

const cache = new Map<string, PlaceDetails>()

export function getCachedDetails(placeId: string): PlaceDetails | undefined {
  return cache.get(placeId)
}

export function setCachedDetails(placeId: string, details: PlaceDetails): void {
  cache.set(placeId, details)
}

/** Invalida una entrada. Lo usa el boton de reintentar. */
export function clearCachedDetails(placeId: string): void {
  cache.delete(placeId)
}

/** Vacia la cache entera. Para aislar tests entre si. */
export function clearDetailsCache(): void {
  cache.clear()
}

/**
 * Devuelve la ficha, del cache si esta, y si no la pide y la guarda.
 *
 * Siempre asincrona, incluso cuando acierta el cache. Es deliberado: quien la
 * usa trata los dos casos igual y no necesita fijar estado de forma sincrona
 * dentro de un efecto.
 */
export async function getOrFetchDetails(
  placeId: string,
  fetchDetails: (placeId: string) => Promise<PlaceDetails>,
): Promise<PlaceDetails> {
  const cached = cache.get(placeId)
  if (cached !== undefined) {
    return cached
  }

  const fresh = await fetchDetails(placeId)
  cache.set(placeId, fresh)
  return fresh
}
