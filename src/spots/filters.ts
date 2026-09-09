/**
 * Filtros de spots y su representacion en la URL.
 *
 * Funciones puras, sin React ni router, para poder testear la lectura y
 * escritura de parametros sin montar nada.
 *
 * AL LEER LA URL NO SE ROMPE NUNCA. Un parametro con basura, un estado que no
 * existe o una categoria borrada se descartan en silencio y el resto del filtro
 * sigue en pie. La alternativa seria que un enlace viejo dejara la app
 * inservible, que es peor que ignorar un trozo del filtro.
 *
 * Los nombres son cortos a proposito porque van a la barra de direcciones:
 *   ?q=texto&cat=<id>,<id>&tag=vistas,barato&v=si
 *
 * Las categorias viajan por id y no por etiqueta: el id es estable (constante
 * en el codigo desde la semilla) mientras que la etiqueta la puede renombrar el
 * usuario, y un enlace guardado dejaria de funcionar. El precio es una URL mas
 * fea, que para uso personal compensa.
 */
import type { SpotFilters } from '../db/repositories/spots'

export type VisitedFilter = 'all' | 'visited' | 'pending'

export interface SpotFiltersState {
  /** Cualquiera de estas categorias (OR). */
  categoryIds: string[]
  /** Todas estas etiquetas (AND). */
  tags: string[]
  visited: VisitedFilter
  search: string
}

export const EMPTY_FILTERS: SpotFiltersState = {
  categoryIds: [],
  tags: [],
  visited: 'all',
  search: '',
}

const PARAM_SEARCH = 'q'
const PARAM_CATEGORIES = 'cat'
const PARAM_TAGS = 'tag'
const PARAM_VISITED = 'v'

/** Valores del parametro de estado, elegidos para leerse de un vistazo. */
const VISITED_TO_PARAM: Record<Exclude<VisitedFilter, 'all'>, string> = {
  visited: 'si',
  pending: 'no',
}

function splitList(raw: string | null): string[] {
  if (raw === null) {
    return []
  }

  const seen = new Set<string>()
  for (const part of raw.split(',')) {
    const trimmed = part.trim()
    if (trimmed !== '') {
      seen.add(trimmed)
    }
  }
  return [...seen]
}

function parseVisited(raw: string | null): VisitedFilter {
  if (raw === VISITED_TO_PARAM.visited) {
    return 'visited'
  }
  if (raw === VISITED_TO_PARAM.pending) {
    return 'pending'
  }
  // Cualquier otra cosa, incluido un valor inventado, es "todos".
  return 'all'
}

/**
 * Lee los filtros de la URL.
 *
 * @param knownCategoryIds Ids de categoria que existen ahora mismo. Si se pasa,
 *   las que no esten se descartan. Si es `undefined` (las categorias aun no han
 *   cargado) no se filtra, para no perder el filtro mientras se resuelve la
 *   consulta.
 */
export function parseFilters(
  params: URLSearchParams,
  knownCategoryIds?: ReadonlySet<string>,
): SpotFiltersState {
  const categoryIds = splitList(params.get(PARAM_CATEGORIES))

  return {
    categoryIds:
      knownCategoryIds === undefined
        ? categoryIds
        : categoryIds.filter((id) => knownCategoryIds.has(id)),
    tags: splitList(params.get(PARAM_TAGS)),
    visited: parseVisited(params.get(PARAM_VISITED)),
    search: (params.get(PARAM_SEARCH) ?? '').trim(),
  }
}

/** Escribe los filtros como parametros. Lo que esta vacio no aparece. */
export function filtersToParams(filters: SpotFiltersState): URLSearchParams {
  const params = new URLSearchParams()

  if (filters.search !== '') {
    params.set(PARAM_SEARCH, filters.search)
  }
  if (filters.categoryIds.length > 0) {
    params.set(PARAM_CATEGORIES, filters.categoryIds.join(','))
  }
  if (filters.tags.length > 0) {
    params.set(PARAM_TAGS, filters.tags.join(','))
  }
  if (filters.visited !== 'all') {
    params.set(PARAM_VISITED, VISITED_TO_PARAM[filters.visited])
  }

  return params
}

/** Si hay algo que limpiar. Gobierna la aparicion del boton de limpiar. */
export function hasActiveFilters(filters: SpotFiltersState): boolean {
  return (
    filters.categoryIds.length > 0 ||
    filters.tags.length > 0 ||
    filters.visited !== 'all' ||
    filters.search !== ''
  )
}

/**
 * Traduce al formato que espera `listSpots`.
 *
 * Se construye campo a campo y no con un objeto literal porque
 * `exactOptionalPropertyTypes` prohibe pasar `undefined` explicito.
 */
export function toListSpotsFilters(filters: SpotFiltersState): SpotFilters {
  const result: SpotFilters = {}

  if (filters.categoryIds.length > 0) {
    result.categoryIds = filters.categoryIds
  }
  if (filters.tags.length > 0) {
    result.tags = filters.tags
  }
  if (filters.search !== '') {
    result.search = filters.search
  }
  if (filters.visited === 'visited') {
    result.visited = true
  } else if (filters.visited === 'pending') {
    result.visited = false
  }

  return result
}
