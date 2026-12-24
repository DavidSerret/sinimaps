/** Que se haria con las listas elegidas. Calculo puro: no escribe ni consulta nada. */
import type { Fallback, ImportRow } from '../spots/importList'
import { createRow } from '../spots/importList'
import type { EntryProblem, TakeoutEntry, TakeoutList } from './takeout'

export interface RejectedEntry {
  title: string
  list: string
  problem: EntryProblem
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
  /** Los apartados que se pueden resolver por su nombre, una fila por sitio. */
  named: ImportRow[]
}

/** Cuota diaria de Places configurada en el proyecto de Google Cloud. */
export const DAILY_QUOTA = 200

/**
 * Peticiones a Places: una por spot nuevo y una por sitio que se busque por su
 * nombre. `retries` son las que se sumarian si ninguna direccion diera resultado.
 */
export function estimateRequests({ rows, named }: Pick<ImportPlan, 'rows' | 'named'>) {
  return {
    byId: rows.length,
    byName: named.length,
    retries: named.filter((row) => row.hint !== '').length,
  }
}

/** Une las notas de un mismo sitio que venga en varias listas. */
function mergeNotes(current: string, added: string): string {
  return current.includes(added)
    ? current
    : [current, added].filter((note) => note !== '').join('\n')
}

/**
 * Anade la entrada a su fila, o crea la fila si es la primera de ese sitio. La
 * clave hace de id, para reconocer la fila al recalcular el plan.
 *
 * @returns `false` si ya habia fila.
 */
function addToRow(
  rows: Map<string, ImportRow>,
  key: string,
  entry: TakeoutEntry,
  tags: string[],
  fallback: Fallback | null,
): boolean {
  const existing = rows.get(key)
  if (existing === undefined) {
    const { title, placeId, notes, hint, near } = entry
    rows.set(key, { ...createRow(title), id: key, placeId, tags, notes, hint, near, fallback })
    return true
  }
  existing.tags = [...new Set([...existing.tags, ...tags])]
  existing.notes = mergeNotes(existing.notes, entry.notes)
  existing.hint ||= entry.hint
  existing.near ??= entry.near
  return false
}

export function planImport(
  lists: readonly TakeoutList[],
  savedPlaceIds: ReadonlySet<string>,
  /** Los identificadores que Google ya ha dicho que no reconoce. */
  gonePlaceIds: ReadonlySet<string>,
  /** Filas ya guardadas por su nombre: su `placeId` no coincide con el del fichero. */
  resolvedIds: ReadonlySet<string> = new Set(),
): ImportPlan {
  const plan: ImportPlan = {
    total: 0,
    saved: 0,
    repeated: 0,
    rows: [],
    rejected: [],
    named: [],
  }
  const byPlace = new Map<string, ImportRow>()
  const byName = new Map<string, ImportRow>()

  for (const list of lists) {
    for (const entry of list.entries) {
      plan.total += 1
      const { placeId } = entry
      const tags = [list.name, ...entry.tags]
      const problem = placeId !== null && gonePlaceIds.has(placeId) ? 'gone' : entry.problem
      // Sin identificador, dos entradas son el mismo sitio si comparten enlace. Por
      // el nombre solo se unirian dos locales de una misma cadena.
      const key = placeId ?? [entry.url, entry.title, entry.hint].join('|')

      if (resolvedIds.has(key)) {
        plan.saved += 1
        continue
      }
      if (placeId === null || problem !== null) {
        plan.rejected.push({ title: entry.title, list: list.name, problem: problem ?? 'noId' })
        // Una web guardada no es un sitio: buscarla por su titulo daria cualquier cosa.
        if (entry.title !== '' && problem !== 'notMaps') {
          addToRow(byName, key, entry, tags, problem === 'gone' ? 'unrecognised' : 'noId')
        }
        continue
      }
      if (savedPlaceIds.has(placeId)) {
        plan.saved += 1
        continue
      }

      if (!addToRow(byPlace, key, entry, tags, null)) {
        plan.repeated += 1
      }
    }
  }

  plan.rows = [...byPlace.values()]
  plan.named = [...byName.values()]
  return plan
}
