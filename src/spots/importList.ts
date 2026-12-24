/**
 * Importacion de listas de sitios: la logica, sin React.
 *
 * Nada de lo que hay aqui escribe en la base. Las filas viven en memoria hasta
 * que el usuario guarda.
 */
import type { Uuid } from '../db/types'
import { normalizeText } from '../lib/text'
import { wait } from '../lib/wait'
import type { PlaceCandidate, PlacesError } from '../places/client'
import { isServiceWideError } from '../places/client'
import { categoryForPrimaryType } from '../places/typeMapping'

/**
 * Lineas por importacion. Es un limite de coste: cada una es una busqueda por
 * texto, que se factura mas cara que el autocompletado.
 */
export const MAX_LINES = 25

/** Pausa entre una busqueda y la siguiente. */
const PAUSE_MS = 300

/** Vinetas y numeracion con las que suelen venir las listas copiadas. */
const LIST_MARKER = /^(?:[-*•·–]|\d{1,3}[.)])\s+/u

export interface ParsedList {
  /** Lo que se va a buscar, como mucho `MAX_LINES`. */
  queries: string[]
  /** Lo que no cabe en esta importacion. */
  overflow: string[]
  /** Lineas omitidas por repetir otra anterior. */
  repeated: number
}

export function parseList(text: string): ParsedList {
  const seen = new Set<string>()
  const lines: string[] = []
  let repeated = 0

  for (const raw of text.split(/\r\n|\r|\n/u)) {
    const line = raw.trim().replace(LIST_MARKER, '').trim()
    const key = normalizeText(line)
    if (key === '') {
      continue
    }
    if (seen.has(key)) {
      repeated += 1
      continue
    }
    seen.add(key)
    lines.push(line)
  }

  return { queries: lines.slice(0, MAX_LINES), overflow: lines.slice(MAX_LINES), repeated }
}

/** `unrecognised`: Google no reconocio el identificador. `noId`: no lo traia. */
export type Fallback = 'unrecognised' | 'noId'

/** Un sitio de un fichero que hay que resolver por su nombre, con lo que es del usuario. */
export interface NamedPlace {
  /** Lo que se busca. Siempre una sola linea. */
  text: string
  tags: string[]
  notes: string
  fallback: Fallback
}

/** Para reconocer una linea aunque cambien mayusculas, acentos o vinetas. */
export function lineKey(line: string): string {
  return normalizeText(line.trim().replace(LIST_MARKER, '').trim())
}

/** Une las notas de un mismo sitio que venga en varias listas. */
export function mergeNotes(current: string, added: string): string {
  return current.includes(added)
    ? current
    : [current, added].filter((note) => note !== '').join('\n')
}

/** Anota los sitios por linea, sumandolos a los que ya hubiera. */
export function addNamedPlaces(
  current: ReadonlyMap<string, NamedPlace>,
  added: readonly NamedPlace[],
): ReadonlyMap<string, NamedPlace> {
  const next = new Map(current)
  for (const place of added) {
    const key = lineKey(place.text)
    const existing = next.get(key)
    next.set(key, {
      ...place,
      tags: [...new Set([...(existing?.tags ?? []), ...place.tags])],
      notes: mergeNotes(existing?.notes ?? '', place.notes),
    })
  }
  return next
}

export interface ImportRow {
  id: string
  /** Lo que escribio el usuario, o el titulo que traia el fichero. */
  query: string
  /** Solo si el fichero ya identificaba el sitio. */
  placeId: string | null
  /** Propias de esta fila, ademas de las comunes. */
  tags: string[]
  notes: string
  /** Por que se busca por nombre algo que venia de un fichero; si no, `null`. */
  fallback: Fallback | null
  search: 'waiting' | 'done' | 'failed'
  /** Cuando respondio Google: desde ahi cuentan los 30 dias de las coordenadas. */
  searchedAt: number
  candidates: PlaceCandidate[]
  selectedId: string | null
  discarded: boolean
  /** `null` mientras se mantenga la sugerencia de Google. */
  name: string | null
  /** `null` mientras siga a la categoria comun. */
  categoryId: Uuid | null
}

export function createRow(query: string): ImportRow {
  return {
    id: crypto.randomUUID(),
    query,
    placeId: null,
    tags: [],
    notes: '',
    fallback: null,
    search: 'waiting',
    searchedAt: 0,
    candidates: [],
    selectedId: null,
    discarded: false,
    name: null,
    categoryId: null,
  }
}

export function selectedCandidate(row: ImportRow): PlaceCandidate | undefined {
  return row.candidates.find((candidate) => candidate.placeId === row.selectedId)
}

export function rowName(row: ImportRow): string {
  return row.name ?? selectedCandidate(row)?.googleName ?? ''
}

/** `null`: la que corresponda al tipo de Google, u "Otro" si no hay ninguna. */
export type BulkCategory = Uuid | null

export function rowCategory(row: ImportRow, bulk: BulkCategory): Uuid {
  if (row.categoryId !== null) {
    return row.categoryId
  }
  return bulk ?? categoryForPrimaryType(selectedCandidate(row)?.primaryType)
}

export type RowStatus =
  /** Aun sin buscar, o la busqueda fallo. */
  | 'waiting'
  | 'failed'
  | 'notFound'
  /** Varias coincidencias y ninguna elegida. */
  | 'pending'
  | 'discarded'
  /** El sitio ya esta entre mis spots. */
  | 'saved'
  /** Otra fila anterior ya va a guardar el mismo sitio. */
  | 'repeated'
  | 'unnamed'
  | 'confirmed'

/**
 * Estado de cada fila, por id. Se calcula para toda la lista a la vez porque
 * una fila puede repetir el sitio de otra: descartar la primera libera a la
 * segunda.
 */
export function rowStatuses(
  rows: readonly ImportRow[],
  savedPlaceIds: ReadonlySet<string>,
): Map<string, RowStatus> {
  const claimed = new Set<string>()
  const statuses = new Map<string, RowStatus>()

  for (const row of rows) {
    statuses.set(row.id, statusOf(row, savedPlaceIds, claimed))
  }
  return statuses
}

function statusOf(
  row: ImportRow,
  savedPlaceIds: ReadonlySet<string>,
  claimed: Set<string>,
): RowStatus {
  if (row.discarded) return 'discarded'
  if (row.search !== 'done') return row.search
  if (row.candidates.length === 0) return 'notFound'
  if (row.selectedId === null) return 'pending'
  if (savedPlaceIds.has(row.selectedId)) return 'saved'
  if (claimed.has(row.selectedId)) return 'repeated'
  claimed.add(row.selectedId)
  return rowName(row).trim() === '' ? 'unnamed' : 'confirmed'
}

/** Filas en las que el usuario todavia tiene algo que decidir. */
export function needsAttention(status: RowStatus | undefined): boolean {
  return status === 'waiting' || status === 'failed' || status === 'pending' || status === 'unnamed'
}

export interface SearchRowsOptions {
  signal: AbortSignal
  onResult: (rowId: string, result: Partial<ImportRow>) => void
  pauseMs?: number
}

/**
 * Busca las filas de una en una y va entregando cada resultado.
 *
 * Se detiene si falla el servicio entero (cuota, red, permisos): las filas que
 * falten siguen en espera y las ya resueltas no se tocan. El fallo de una fila
 * suelta no detiene a las demas.
 *
 * @returns el error que la detuvo, o `null` si llego al final o se cancelo.
 */
export async function searchRows(
  rows: readonly ImportRow[],
  search: (row: ImportRow) => Promise<PlaceCandidate[]>,
  { signal, onResult, pauseMs = PAUSE_MS }: SearchRowsOptions,
): Promise<PlacesError | null> {
  let first = true

  for (const row of rows) {
    if (!first) {
      await wait(pauseMs)
    }
    first = false
    if (signal.aborted) {
      return null
    }

    try {
      const candidates = await search(row)
      const [only] = candidates
      onResult(row.id, {
        search: 'done',
        searchedAt: Date.now(),
        candidates,
        // Con varias no se elige por el usuario, ni aunque una parezca obvia.
        selectedId: candidates.length === 1 && only !== undefined ? only.placeId : null,
      })
    } catch (error) {
      if (isServiceWideError(error)) {
        return error
      }
      onResult(row.id, { search: 'failed' })
    }
  }

  return null
}
