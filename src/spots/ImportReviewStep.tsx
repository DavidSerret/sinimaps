/** Segundo paso: revisar el lote entero antes de guardar nada. */
import { LoaderCircle } from 'lucide-react'
import { useState } from 'react'

import { useCategories } from '../db/hooks'
import type { Category } from '../db/types'
import type { SearchArea } from '../lib/geo'
import { AreaSummary } from './ImportPasteStep'
import { ImportRowCard } from './ImportRowCard'
import { PoweredByGoogle } from './PoweredByGoogle'
import type { BulkCategory, ImportRow } from './importList'
import { needsAttention, rowStatuses } from './importList'

interface ImportReviewStepProps {
  rows: readonly ImportRow[]
  /** `null` si los sitios no se han buscado por zona. */
  area: SearchArea | null
  /** `undefined` mientras se consulta la base. */
  savedPlaceIds: ReadonlySet<string> | undefined
  bulkCategory: BulkCategory
  onBulkCategoryChange: (category: BulkCategory) => void
  rawTags: string
  onRawTagsChange: (rawTags: string) => void
  searching: boolean
  saving: boolean
  error: string | null
  onRowChange: (rowId: string, changes: Partial<ImportRow>) => void
  onStop: () => void
  onResume: () => void
  onDiscardAll: () => void
  onSave: () => void
}

const FIELD =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 focus:outline-none'

const NOTHING_SAVED: ReadonlySet<string> = new Set()
const NO_CATEGORIES: readonly Category[] = []

/** Filas que se pintan de una vez. Cientos de golpe bloquearian la interfaz. */
const PAGE = 50

export function ImportReviewStep({
  rows,
  area,
  savedPlaceIds,
  bulkCategory,
  onBulkCategoryChange,
  rawTags,
  onRawTagsChange,
  searching,
  saving,
  error,
  onRowChange,
  onStop,
  onResume,
  onDiscardAll,
  onSave,
}: ImportReviewStepProps) {
  const categories = useCategories() ?? NO_CATEGORIES
  const [visible, setVisible] = useState(PAGE)
  const [confirmingDiscard, setConfirmingDiscard] = useState(false)

  const known = savedPlaceIds ?? NOTHING_SAVED
  const statuses = rowStatuses(rows, known)
  const all = [...statuses.values()]
  const ready = all.filter((status) => status === 'confirmed').length
  const unresolved = all.filter(needsAttention).length
  const unsearched = rows.filter((row) => row.search !== 'done').length

  return (
    <>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {area !== null && (
          <p className="text-xs text-slate-500">
            Zona de referencia: <AreaSummary area={area} />
          </p>
        )}

        {error !== null && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        )}

        {searching ? (
          <div className="space-y-2">
            <p role="status" className="flex items-center gap-2 text-sm text-slate-600">
              <LoaderCircle aria-hidden className="size-4 animate-spin" />
              Buscando: {rows.length - unsearched} de {rows.length}
              <button type="button" onClick={onStop} className="font-medium text-sky-700">
                Parar
              </button>
            </p>
            <div
              role="progressbar"
              aria-label="Progreso"
              aria-valuenow={rows.length - unsearched}
              aria-valuemax={rows.length}
              className="h-1.5 overflow-hidden rounded-full bg-slate-200"
            >
              <div
                className="h-full bg-sky-600"
                style={{ width: `${String((100 * (rows.length - unsearched)) / rows.length)}%` }}
              />
            </div>
          </div>
        ) : (
          unsearched > 0 && (
            <button
              type="button"
              onClick={onResume}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Buscar las {unsearched} que faltan
            </button>
          )
        )}

        <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3">
          <label className="block text-xs font-medium text-slate-500">
            Categoría para todas
            <select
              value={bulkCategory ?? ''}
              onChange={(event) => {
                onBulkCategoryChange(event.target.value === '' ? null : event.target.value)
              }}
              className={FIELD}
            >
              <option value="">Según Google</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-500">
            Etiquetas para todas
            <input
              type="text"
              value={rawTags}
              onChange={(event) => {
                onRawTagsChange(event.target.value)
              }}
              placeholder="separadas, por, comas"
              className={FIELD}
            />
          </label>
          <p className="col-span-2 text-xs text-slate-500">
            La categoría no cambia las filas en las que ya hayas elegido otra.
          </p>
        </div>

        <ul aria-label="Sitios por revisar" className="space-y-3">
          {rows.slice(0, visible).map((row) => (
            <ImportRowCard
              key={row.id}
              row={row}
              status={statuses.get(row.id) ?? 'waiting'}
              center={area?.center ?? null}
              savedPlaceIds={known}
              categories={categories}
              bulkCategory={bulkCategory}
              onChange={onRowChange}
            />
          ))}
        </ul>

        {rows.length > visible && (
          <button
            type="button"
            onClick={() => {
              setVisible(visible + PAGE)
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Ver más ({rows.length - visible} sin mostrar)
          </button>
        )}

        <PoweredByGoogle />
      </div>

      <footer className="shrink-0 border-t border-slate-200 p-4">
        {rows.length > visible && ready > 0 && (
          <p className="mb-2 text-xs text-slate-500">
            Se guardan también los que no se muestran, con el nombre sugerido por Google.
          </p>
        )}
        {unresolved > 0 && !searching && (
          <p className="mb-2 text-sm text-amber-800">
            {unresolved} sin resolver: no se guardarán, pero seguirán aquí.
          </p>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              if (confirmingDiscard) {
                onDiscardAll()
              } else {
                setConfirmingDiscard(true)
              }
            }}
            onBlur={() => {
              setConfirmingDiscard(false)
            }}
            className={`rounded-lg border px-3 py-2 text-sm font-medium ${
              confirmingDiscard
                ? 'border-red-600 bg-red-600 text-white'
                : 'border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {confirmingDiscard ? 'Confirmar' : 'Descartar todo'}
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={ready === 0 || searching || saving || savedPlaceIds === undefined}
            className="flex-1 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {ready === 1 ? 'Guardar 1 spot' : `Guardar ${String(ready)} spots`}
          </button>
        </div>
      </footer>
    </>
  )
}
