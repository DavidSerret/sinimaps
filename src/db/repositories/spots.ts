/**
 * Repositorio de spots.
 *
 * RESTRICCION LEGAL (DECISIONS.md): aqui solo se persisten `googlePlaceId` y las
 * coordenadas con su `coordsFetchedAt`. Nombre oficial, direccion, fotos,
 * horarios y valoraciones de Google se piden en vivo a Place Details al
 * renderizar. Antes de anadir cualquier campo nuevo procedente de Places hay
 * que contrastarlo con esa restriccion.
 *
 * El refresco de coordenadas caducadas vive en `refreshCoordinatesIfStale`, al
 * final de este fichero, y alli esta explicado por que se permite. Lo usan el
 * barrido de arranque y la ficha.
 *
 * TODO (relacionado): poblar `city` y `country` por reverse geocoding contra
 * Nominatim (OpenStreetMap), NO con los address components de Place Details.
 * Los datos de Nominatim son ODbL y si pueden almacenarse citando la fuente,
 * que es justo lo que Places no permite. Hasta que exista esa integracion, los
 * dos campos los escribe el usuario a mano.
 */
import Dexie from 'dexie'

import { normalizeText } from '../../lib/text'
import { db } from '../client'
import { COORDS_MAX_AGE_MS, NOT_DELETED } from '../constants'
import type { SpotRow } from '../rows'
import { toFlag, toSpot } from '../rows'
import { NotFoundError, assertRating, newId, nextUpdatedAt, normalizeTags, now } from '../support'
import type { Spot, Timestamp, Uuid } from '../types'

export interface CreateSpotInput {
  googlePlaceId: string
  lat: number
  lng: number
  name: string
  categoryId: Uuid
  tags?: readonly string[]
  notes?: string
  personalRating?: number | null
  visited?: boolean
  city?: string
  country?: string
  /** Por defecto, ahora: se acaban de pedir a Places. */
  coordsFetchedAt?: Timestamp
}

export interface SpotChanges {
  googlePlaceId?: string
  lat?: number
  lng?: number
  coordsFetchedAt?: Timestamp
  name?: string
  categoryId?: Uuid
  tags?: readonly string[]
  notes?: string
  personalRating?: number | null
  visited?: boolean
  city?: string
  country?: string
}

export interface SpotFilters {
  /** Cualquiera de estas categorias (OR): cada spot solo tiene una. */
  categoryIds?: readonly Uuid[]
  /** Todas estas etiquetas (AND): cada etiqueta estrecha el resultado. */
  tags?: readonly string[]
  visited?: boolean
  /** Texto libre sobre nombre, notas, ciudad, pais y etiquetas. */
  search?: string
  /** Por defecto `false`: las listas nunca muestran borrados logicos. */
  includeDeleted?: boolean
}

function matchesFilters(row: SpotRow, filters: SpotFilters): boolean {
  if (filters.includeDeleted !== true && row.deletedAt !== NOT_DELETED) {
    return false
  }

  const { categoryIds } = filters
  if (
    categoryIds !== undefined &&
    categoryIds.length > 0 &&
    !categoryIds.includes(row.categoryId)
  ) {
    return false
  }

  if (filters.visited !== undefined && row.visited !== toFlag(filters.visited)) {
    return false
  }

  const { tags } = filters
  if (tags !== undefined && tags.length > 0) {
    const present = new Set(row.tags.map(normalizeText))
    if (!tags.every((tag) => present.has(normalizeText(tag)))) {
      return false
    }
  }

  const search = filters.search === undefined ? '' : normalizeText(filters.search)
  if (search !== '') {
    const haystack = normalizeText(
      [row.name, row.notes, row.city, row.country, row.tags.join(' ')].join(' '),
    )
    const terms = search.split(/\s+/u).filter((term) => term !== '')
    if (!terms.every((term) => haystack.includes(term))) {
      return false
    }
  }

  return true
}

/**
 * Lee las filas candidatas por el indice mas estrecho disponible.
 *
 * El resto de condiciones se resuelve en memoria: para una app personal con
 * cientos de spots va holgado y evita multiplicar indices compuestos.
 */
async function readCandidates(filters: SpotFilters): Promise<SpotRow[]> {
  if (filters.includeDeleted === true) {
    return db.spots.toArray()
  }

  const { categoryIds } = filters
  if (categoryIds !== undefined && categoryIds.length > 0) {
    return db.spots
      .where('[deletedAt+categoryId]')
      .anyOf(categoryIds.map((categoryId) => [NOT_DELETED, categoryId]))
      .toArray()
  }

  return db.spots
    .where('[deletedAt+updatedAt]')
    .between([NOT_DELETED, Dexie.minKey], [NOT_DELETED, Dexie.maxKey])
    .toArray()
}

/** Lista spots, mas recientes primero. Excluye los borrados salvo que se pida. */
export async function listSpots(filters: SpotFilters = {}): Promise<Spot[]> {
  const rows = await readCandidates(filters)
  return rows
    .filter((row) => matchesFilters(row, filters))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map(toSpot)
}

/** Devuelve el spot vivo con ese id, o `undefined` si no existe o esta borrado. */
export async function getSpot(id: Uuid): Promise<Spot | undefined> {
  const row = await db.spots.get(id)
  if (row === undefined || row.deletedAt !== NOT_DELETED) {
    return undefined
  }
  return toSpot(row)
}

/** Devuelve el spot aunque este borrado logicamente. */
export async function getSpotIncludingDeleted(id: Uuid): Promise<Spot | undefined> {
  const row = await db.spots.get(id)
  return row === undefined ? undefined : toSpot(row)
}

export async function createSpot(input: CreateSpotInput): Promise<Spot> {
  const rating = input.personalRating ?? null
  assertRating(rating)

  const timestamp = now()
  const row: SpotRow = {
    id: newId(),
    googlePlaceId: input.googlePlaceId,
    lat: input.lat,
    lng: input.lng,
    coordsFetchedAt: input.coordsFetchedAt ?? timestamp,
    placeMissingSince: null,
    name: input.name,
    categoryId: input.categoryId,
    tags: normalizeTags(input.tags ?? []),
    notes: input.notes ?? '',
    personalRating: rating,
    visited: toFlag(input.visited ?? false),
    city: input.city ?? '',
    country: input.country ?? '',
    createdAt: timestamp,
    updatedAt: timestamp,
    coordsUpdatedAt: timestamp,
    deletedAt: NOT_DELETED,
  }

  await db.spots.add(row)
  return toSpot(row)
}

/**
 * Alta en lote. Omite los sitios que ya tenga guardados y los repetidos dentro
 * del propio lote. Todo o nada: un fallo a medias no deja media lista guardada.
 *
 * @returns solo los spots creados.
 */
export async function createSpots(inputs: readonly CreateSpotInput[]): Promise<Spot[]> {
  return db.transaction('rw', db.spots, async () => {
    const existing = await db.spots
      .where('googlePlaceId')
      .anyOf(inputs.map((input) => input.googlePlaceId))
      .toArray()
    const taken = new Set(
      existing.filter((row) => row.deletedAt === NOT_DELETED).map((row) => row.googlePlaceId),
    )

    const created: Spot[] = []
    for (const input of inputs) {
      if (!taken.has(input.googlePlaceId)) {
        taken.add(input.googlePlaceId)
        created.push(await createSpot(input))
      }
    }
    return created
  })
}

/**
 * Aplica cambios y refresca `updatedAt`.
 *
 * La marca la pone el repositorio, nunca el componente que llama.
 */
export async function updateSpot(id: Uuid, changes: SpotChanges): Promise<Spot> {
  return db.transaction('rw', db.spots, async () => {
    const current = await db.spots.get(id)
    if (current === undefined) {
      throw new NotFoundError('spot', id)
    }

    const patch: Partial<SpotRow> = { updatedAt: nextUpdatedAt(current.updatedAt) }

    if (changes.googlePlaceId !== undefined) patch.googlePlaceId = changes.googlePlaceId
    if (changes.lat !== undefined) patch.lat = changes.lat
    if (changes.lng !== undefined) patch.lng = changes.lng
    if (changes.coordsFetchedAt !== undefined) patch.coordsFetchedAt = changes.coordsFetchedAt
    const { googlePlaceId, lat, lng, coordsFetchedAt } = changes
    if ([googlePlaceId, lat, lng, coordsFetchedAt].some((value) => value !== undefined)) {
      patch.coordsUpdatedAt = nextUpdatedAt(current.coordsUpdatedAt)
    }
    if (changes.name !== undefined) patch.name = changes.name
    if (changes.categoryId !== undefined) patch.categoryId = changes.categoryId
    if (changes.tags !== undefined) patch.tags = normalizeTags(changes.tags)
    if (changes.notes !== undefined) patch.notes = changes.notes
    if (changes.visited !== undefined) patch.visited = toFlag(changes.visited)
    if (changes.city !== undefined) patch.city = changes.city
    if (changes.country !== undefined) patch.country = changes.country
    if (changes.personalRating !== undefined) {
      assertRating(changes.personalRating)
      patch.personalRating = changes.personalRating
    }

    await db.spots.update(id, patch)
    return toSpot({ ...current, ...patch })
  })
}

/** Borrado logico: marca `deletedAt`. El registro sigue en la tabla. */
export async function softDeleteSpot(id: Uuid): Promise<void> {
  return db.transaction('rw', db.spots, async () => {
    const current = await db.spots.get(id)
    if (current === undefined) {
      throw new NotFoundError('spot', id)
    }
    const timestamp = nextUpdatedAt(current.updatedAt)
    await db.spots.update(id, { deletedAt: timestamp, updatedAt: timestamp })
  })
}

/** Deshace un borrado logico. */
export async function restoreSpot(id: Uuid): Promise<void> {
  return db.transaction('rw', db.spots, async () => {
    const current = await db.spots.get(id)
    if (current === undefined) {
      throw new NotFoundError('spot', id)
    }
    const timestamp = nextUpdatedAt(current.updatedAt)
    await db.spots.update(id, { deletedAt: NOT_DELETED, updatedAt: timestamp })
  })
}

/** Las coordenadas caducan a los 30 dias. */
export function areCoordsStale(spot: Spot, at: Timestamp = now()): boolean {
  return at - spot.coordsFetchedAt > COORDS_MAX_AGE_MS
}

/**
 * Spots cuyas coordenadas han caducado y todavia se pueden refrescar.
 *
 * Incluye los borrados logicos: su fila sigue en disco con sus coordenadas, asi
 * que el plazo tambien les afecta. Excluye los que Google ya no reconoce, para
 * no gastar una peticion en ellos en cada arranque.
 */
export async function listSpotsWithStaleCoords(at: Timestamp = now()): Promise<Spot[]> {
  const rows = await db.spots
    .where('coordsFetchedAt')
    .below(at - COORDS_MAX_AGE_MS)
    .toArray()
  return rows.filter((row) => row.placeMissingSince === null).map(toSpot)
}

/**
 * Anota que Google ya no reconoce el sitio. El spot y mis notas se conservan.
 *
 * Avanza `coordsUpdatedAt` y no `updatedAt`, por lo mismo que
 * `refreshCoordinatesIfStale`.
 */
export async function markPlaceMissing(id: Uuid): Promise<void> {
  await db.spots
    .where('id')
    .equals(id)
    .modify((row) => {
      row.placeMissingSince = now()
      row.coordsUpdatedAt = nextUpdatedAt(row.coordsUpdatedAt)
    })
}

/**
 * Vuelve a sellar las coordenadas de un spot con las que acaba de devolver
 * Place Details, pero SOLO si las guardadas han superado los 30 dias.
 *
 * ============================================================================
 * JUNTO CON EL ALTA, ES LA UNICA ESCRITURA QUE PERSISTE UN DATO DE PLACES.
 *
 * Es legitima porque las coordenadas tienen una excepcion explicita en los
 * terminos de Google Maps Platform: se pueden cachear hasta 30 dias. Por eso
 * `coordsFetchedAt` existe, y por eso hay que volver a pedirlas al vencer.
 *
 * NO ES UN PRECEDENTE PARA NINGUN OTRO CAMPO. El nombre, la direccion, el
 * horario, la valoracion y las fotos NO tienen esa excepcion: se piden en vivo
 * cada vez que se abre la ficha y no tocan disco jamas. Si alguien llega aqui
 * buscando justificacion para guardar `formattedAddress` "que total ya
 * guardamos lat/lng", la respuesta es no.
 * ============================================================================
 *
 * No toca `updatedAt`, que decide que version de mis datos gana al sincronizar o
 * al importar una copia: un refresco automatico no puede imponerse a una nota que
 * yo haya editado en otro sitio. Avanza su propio reloj, `coordsUpdatedAt`, para
 * llegar igualmente a los demas dispositivos.
 *
 * @returns `true` si escribio, `false` si las coordenadas seguian vigentes.
 */
export async function refreshCoordinatesIfStale(
  spot: Spot,
  coords: { lat: number; lng: number },
): Promise<boolean> {
  return db.transaction('rw', db.spots, async () => {
    // Se relee: la sincronizacion puede haber traido unas mas nuevas, o el spot
    // apuntar ya a otro sitio.
    const row = await db.spots.get(spot.id)
    if (
      row === undefined ||
      row.googlePlaceId !== spot.googlePlaceId ||
      !areCoordsStale(toSpot(row))
    ) {
      return false
    }

    await db.spots.update(spot.id, {
      lat: coords.lat,
      lng: coords.lng,
      coordsFetchedAt: now(),
      placeMissingSince: null,
      coordsUpdatedAt: nextUpdatedAt(row.coordsUpdatedAt),
    })
    return true
  })
}
