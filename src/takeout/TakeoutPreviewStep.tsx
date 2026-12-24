/** Segundo paso: que trae el fichero y que se haria con ello. Aun sin consultar nada. */
import { TriangleAlert } from 'lucide-react'

import type { ImportPlan, RejectedEntry } from './plan'
import { DAILY_QUOTA, estimateRequests } from './plan'
import type { EntryProblem, TakeoutData } from './takeout'

const REASON: Record<EntryProblem, string> = {
  incomplete: 'La fila está incompleta',
  noLink: 'No trae enlace',
  notMaps: 'No es un sitio de Google Maps',
  noId: 'El enlace no identifica el sitio',
  gone: 'Google no reconoce el identificador',
}

function Rejected({ entries }: { entries: readonly RejectedEntry[] }) {
  const groups = new Map<EntryProblem, RejectedEntry[]>()
  for (const entry of entries) {
    groups.set(entry.problem, [...(groups.get(entry.problem) ?? []), entry])
  }

  return (
    <ul aria-label="No se pueden importar" className="space-y-1">
      {[...groups].map(([problem, group]) => (
        <li key={problem}>
          <details className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
            <summary className="cursor-pointer text-slate-700">
              {REASON[problem]}: {group.length}
            </summary>
            <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-xs text-slate-600">
              {group.map((entry, index) => (
                <li key={index}>
                  {entry.title === '' ? '(sin nombre)' : entry.title}{' '}
                  <span className="text-slate-400">· {entry.list}</span>
                </li>
              ))}
            </ul>
          </details>
        </li>
      ))}
    </ul>
  )
}

function Cost({ plan }: { plan: ImportPlan }) {
  const { byId, byName, retries } = estimateRequests(plan)
  const total = byId + byName
  if (total === 0) {
    return null
  }
  return (
    <section aria-label="Coste estimado" className="space-y-2 text-sm text-slate-600">
      <p>
        <span className="font-medium text-slate-800">
          Unas {total} {total === 1 ? 'petición' : 'peticiones'} a Places:
        </span>{' '}
        {[
          byId > 0 ? `${String(byId)} para consultar los spots nuevos` : '',
          byName > 0
            ? `${String(byName)}${byId > 0 ? ' más' : ''} si buscas por su nombre los no identificados`
            : '',
        ]
          .filter((part) => part !== '')
          .join(' y ')}
        .
        {retries > 0 &&
          ` Si alguna dirección del fichero no da resultado, se repite solo con el nombre: hasta ${String(retries)} más.`}
      </p>
      {total > DAILY_QUOTA && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900"
        >
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <span>
            Supera tu cuota diaria de {DAILY_QUOTA}. Elige menos listas, o guarda lo que haya
            llegado cuando se agote y vuelve a cargar el fichero otro día: lo ya guardado no se
            repite.
          </span>
        </p>
      )}
    </section>
  )
}

interface TakeoutPreviewStepProps {
  data: TakeoutData
  selected: ReadonlySet<string>
  onSelectedChange: (selected: ReadonlySet<string>) => void
  /** `null` mientras se consulta que spots hay ya. */
  plan: ImportPlan | null
  canLookup: boolean
  onContinue: () => void
  onResolveByName: () => void
  onReset: () => void
}

export function TakeoutPreviewStep({
  data,
  selected,
  onSelectedChange,
  plan,
  canLookup,
  onContinue,
  onResolveByName,
  onReset,
}: TakeoutPreviewStepProps) {
  const named = plan?.named.length ?? 0
  const count = plan?.rows.length ?? 0

  return (
    <>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {data.ignored.length > 0 && (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            No son listas de sitios y se han ignorado: {data.ignored.join(', ')}
          </p>
        )}

        <fieldset>
          <legend className="text-sm font-medium text-slate-700">Listas a importar</legend>
          <p className="mt-0.5 text-xs text-slate-500">
            El nombre de cada lista será una etiqueta de sus spots.
          </p>
          <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto">
            {data.lists.map((list) => (
              <li key={list.id}>
                <label className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-800 hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={selected.has(list.id)}
                    onChange={(event) => {
                      const next = new Set(selected)
                      if (event.target.checked) {
                        next.add(list.id)
                      } else {
                        next.delete(list.id)
                      }
                      onSelectedChange(next)
                    }}
                    className="size-4 accent-sky-600"
                  />
                  <span className="min-w-0 flex-1 truncate">{list.name}</span>
                  <span className="text-xs text-slate-500">{list.entries.length}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>

        {plan !== null && (
          <>
            <dl
              aria-label="Resumen"
              className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-lg bg-slate-50 p-3 text-sm text-slate-600"
            >
              <dt>Entradas</dt>
              <dd className="text-right">{plan.total}</dd>
              <dt>Ya las tienes</dt>
              <dd className="text-right">{plan.saved}</dd>
              {plan.repeated > 0 && (
                <>
                  <dt>Repetidas entre listas (se unen)</dt>
                  <dd className="text-right">{plan.repeated}</dd>
                </>
              )}
              <dt>No se pueden importar</dt>
              <dd className="text-right">{plan.rejected.length}</dd>
              <dt className="font-semibold text-slate-900">Spots nuevos</dt>
              <dd className="text-right font-semibold text-slate-900">{count}</dd>
            </dl>

            <Cost plan={plan} />

            {plan.rejected.length > 0 && <Rejected entries={plan.rejected} />}

            {named > 0 && (
              <div className="text-sm">
                <button
                  type="button"
                  disabled={!canLookup}
                  onClick={onResolveByName}
                  className="font-medium text-sky-700 hover:underline disabled:cursor-not-allowed disabled:text-slate-400"
                >
                  Buscar {named} por su nombre
                </button>
                <p className="mt-0.5 text-xs text-slate-500">
                  Tendrás que confirmarlos uno a uno: por el nombre, Google puede dar otro sitio.
                </p>
              </div>
            )}
          </>
        )}
      </div>

      <footer className="shrink-0 border-t border-slate-200 p-4">
        {count > 0 && (
          <p className="mb-2 text-xs text-slate-500">
            Takeout no incluye la posición: hay que pedirla a Google, con una consulta facturable
            por sitio. Todavía no se guarda nada.
          </p>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onReset}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Otro fichero
          </button>
          <button
            type="button"
            disabled={count === 0 || !canLookup}
            onClick={onContinue}
            className="flex-1 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {count === 1 ? 'Consultar 1 sitio' : `Consultar ${String(count)} sitios`}
          </button>
        </div>
      </footer>
    </>
  )
}
