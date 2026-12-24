/** Que se haria con las listas elegidas. Calculo puro: no escribe ni consulta nada. */
import type { ImportRow, NamedPlace } from '../spots/importList'
import { createRow, lineKey, mergeNotes } from '../spots/importList'
import type { EntryProblem, TakeoutEntry, TakeoutList } from './takeout'

export interface RejectedEntry {
  title: string
  list: string
  placeId: string | null
  problem: EntryProblem
  /** Para resolverlo por su nombre; `null` si no tiene sentido. */
  named: NamedPlace | null
}

export interface ImportPlan {
  /** Entradas de las listas elegidas. */
  total: number
  /** Las que apuntan a un sitio que ya tengo. */
  saved: number
  /** Las que repiten un sitio de otra lista: se crea uno con las dos etiquetas. */
  repeated: number
  /** Una fila por spot que se crearia. */
  rows: ImportRow[]
  rejected: RejectedEntry[]
  /**
   * Peticiones a Places que costaria, como mucho: una por spot nuevo y una
   * busqueda por cada sitio distinto que haya que resolver por su nombre.
   */
  requests: { byId: number; byName: number }
}

/** Cuota diaria de Places configurada en el proyecto de Google Cloud. */
export const DAILY_QUOTA = 200

function toNamedPlace(
  { title, address, notes, problem }: TakeoutEntry,
  tags: string[],
  gone: boolean,
): NamedPlace | null {
  // Una web guardada no es un sitio: buscarla por su titulo daria cualquier cosa.
  if (title === '' || problem === 'notMaps') {
    return null
  }
  return {
    text: (address === '' ? title : `${title}, ${address}`).replaceAll(/\s+/gu, ' '),
    tags,
    notes,
    fallback: gone ? 'unrecognised' : 'noId',
  }
}

export function planImport(
  lists: readonly TakeoutList[],
  savedPlaceIds: ReadonlySet<string>,
  /** Los identificadores que Google ya ha dicho que no reconoce. */
  gonePlaceIds: ReadonlySet<string>,
): ImportPlan {
  const plan: ImportPlan = {
    total: 0,
    saved: 0,
    repeated: 0,
    rows: [],
    rejected: [],
    requests: { byId: 0, byName: 0 },
  }
  const byPlace = new Map<string, ImportRow>()

  for (const list of lists) {
    for (const entry of list.entries) {
      plan.total += 1
      const { placeId } = entry
      const tags = [list.name, ...entry.tags]
      const problem = placeId !== null && gonePlaceIds.has(placeId) ? 'gone' : entry.problem

      if (placeId === null || problem !== null) {
        plan.rejected.push({
          title: entry.title,
          list: list.name,
          placeId,
          problem: problem ?? 'noId',
          named: toNamedPlace(entry, tags, problem === 'gone'),
        })
        continue
      }
      if (savedPlaceIds.has(placeId)) {
        plan.saved += 1
        continue
      }

      const existing = byPlace.get(placeId)
      if (existing === undefined) {
        byPlace.set(placeId, { ...createRow(entry.title), placeId, tags, notes: entry.notes })
      } else {
        plan.repeated += 1
        existing.tags = [...new Set([...existing.tags, ...tags])]
        existing.notes = mergeNotes(existing.notes, entry.notes)
      }
    }
  }

  plan.rows = [...byPlace.values()]
  plan.requests = {
    byId: plan.rows.length,
    // Las lineas repetidas se buscan una sola vez.
    byName: new Set(namedPlaces(plan).map((place) => lineKey(place.text))).size,
  }
  return plan
}

/** Los no importables que se pueden resolver por su nombre. */
export function namedPlaces({ rejected }: Pick<ImportPlan, 'rejected'>): NamedPlace[] {
  return rejected.flatMap(({ named }) => named ?? [])
}
