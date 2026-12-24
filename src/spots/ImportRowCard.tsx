/** Una fila de la revision: lo que escribi y lo que Google ha resuelto. */
import { memo } from 'react'

import type { Category } from '../db/types'
import type { LatLng } from '../lib/geo'
import { distanceKm, formatKm } from '../lib/geo'
import type { PlaceCandidate } from '../places/client'
import type { BulkCategory, Fallback, ImportRow, RowStatus } from './importList'
import { rowCategory, rowName, selectedCandidate } from './importList'

const STATUS: Record<RowStatus, { label: string; badge: string; card: string }> = {
  waiting: { label: 'Sin buscar', badge: 'bg-slate-100 text-slate-600', card: 'border-slate-200' },
  failed: { label: 'Ha fallado', badge: 'bg-red-100 text-red-800', card: 'border-red-300' },
  notFound: {
    label: 'Sin coincidencias',
    badge: 'bg-slate-100 text-slate-600',
    card: 'border-slate-200',
  },
  pending: {
    label: 'Elige una',
    badge: 'bg-amber-200 text-amber-900',
    card: 'border-amber-400 bg-amber-50',
  },
  discarded: {
    label: 'Descartada',
    badge: 'bg-slate-100 text-slate-500',
    card: 'border-slate-200 opacity-60',
  },
  saved: { label: 'Ya guardado', badge: 'bg-sky-100 text-sky-800', card: 'border-sky-200' },
  repeated: {
    label: 'Repetido en la lista',
    badge: 'bg-sky-100 text-sky-800',
    card: 'border-sky-200',
  },
  unnamed: {
    label: 'Falta el nombre',
    badge: 'bg-amber-200 text-amber-900',
    card: 'border-amber-400',
  },
  confirmed: {
    label: 'Confirmada',
    badge: 'bg-emerald-100 text-emerald-800',
    card: 'border-emerald-300',
  },
}

const FALLBACK: Record<Fallback, string> = {
  unrecognised: 'Google no reconoció su identificador: buscado por el nombre.',
  noId: 'El fichero no lo identificaba: buscado por el nombre.',
}

const LINK = 'text-xs font-medium text-sky-700 hover:underline'

function CandidateSummary({
  candidate,
  center,
  near,
}: {
  candidate: PlaceCandidate
  center: LatLng | null
  near: LatLng | null
}) {
  return (
    <>
      <span className="block text-sm font-medium text-slate-900">{candidate.googleName}</span>
      <span className="block text-xs text-slate-500">
        {candidate.address === '' ? 'Google no da su dirección' : candidate.address}
      </span>
      {center !== null && (
        <span className="block text-xs text-slate-500">
          a {formatKm(distanceKm(center, candidate))} del centro del mapa
        </span>
      )}
      {near !== null && (
        <span className="block text-xs text-slate-500">
          a {formatKm(distanceKm(near, candidate))} de donde lo situaba el fichero
        </span>
      )}
    </>
  )
}

interface ImportRowCardProps {
  row: ImportRow
  status: RowStatus
  /** Para calcular la distancia; `null` si no se busco por zona. */
  center: LatLng | null
  savedPlaceIds: ReadonlySet<string>
  categories: readonly Category[]
  bulkCategory: BulkCategory
  onChange: (rowId: string, changes: Partial<ImportRow>) => void
}

// Memorizada: con cientos de filas, cada respuesta de Google solo debe repintar la
// suya.
export const ImportRowCard = memo(function ImportRowCard({
  row,
  status,
  center,
  savedPlaceIds,
  categories,
  bulkCategory,
  onChange: onRowChange,
}: ImportRowCardProps) {
  const onChange = (changes: Partial<ImportRow>) => {
    onRowChange(row.id, changes)
  }
  const selected = selectedCandidate(row)
  const editable = status === 'confirmed' || status === 'unnamed'
  const hasCandidates = row.candidates.length > 0
  const { label, badge, card } = STATUS[status]
  // En los identificados el punto no aporta nada: Google ya ha dicho cual es.
  const near = row.fallback === null ? null : row.near

  return (
    <li aria-label={row.query} className={`rounded-lg border p-3 ${card}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-sm break-words text-slate-600">«{row.query}»</p>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${badge}`}>
          {status === 'pending' && row.candidates.length === 1 ? 'Por confirmar' : label}
        </span>
      </div>

      {row.fallback !== null && (
        <div className="mt-1 space-y-0.5 text-xs text-amber-800">
          <p>{FALLBACK[row.fallback]}</p>
          {row.hint !== '' && <p>Según el fichero: {row.hint}</p>}
          {status === 'pending' && <p>Comprueba la dirección y tócalo si es el tuyo.</p>}
        </div>
      )}

      {status === 'pending' && (
        <ul className="mt-2 space-y-1.5">
          {row.candidates.map((candidate) => (
            <li key={candidate.placeId}>
              <button
                type="button"
                onClick={() => {
                  onChange({ selectedId: candidate.placeId })
                }}
                className="w-full rounded-lg border border-slate-300 bg-white p-2 text-left hover:border-sky-500 hover:bg-sky-50"
              >
                <CandidateSummary candidate={candidate} center={center} near={near} />
                {savedPlaceIds.has(candidate.placeId) && (
                  <span className="text-xs font-medium text-sky-800">Ya guardado</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected !== undefined && status !== 'discarded' && (
        <div className="mt-2">
          <CandidateSummary candidate={selected} center={center} near={near} />
        </div>
      )}

      {(row.tags.length > 0 || row.notes !== '') && status !== 'discarded' && (
        <div className="mt-2 space-y-0.5 text-xs text-slate-600">
          {row.tags.length > 0 && <p>Etiquetas: {row.tags.join(', ')}</p>}
          {row.notes !== '' && <p className="whitespace-pre-line">Nota: {row.notes}</p>}
        </div>
      )}

      {editable && (
        <div className="mt-2 space-y-2">
          <label className="block text-xs font-medium text-slate-500">
            Nombre
            <input
              type="text"
              value={rowName(row)}
              onChange={(event) => {
                onChange({ name: event.target.value })
              }}
              className={`mt-1 w-full rounded-lg border px-2 py-1.5 text-sm font-normal text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 focus:outline-none ${
                row.name === null ? 'border-dashed border-slate-400 italic' : 'border-slate-300'
              }`}
            />
          </label>
          {row.name === null ? (
            <p className="text-xs text-slate-500">
              Sugerido por Google. Cámbialo si prefieres el tuyo.
            </p>
          ) : (
            <button
              type="button"
              onClick={() => {
                onChange({ name: null })
              }}
              className={LINK}
            >
              Volver al nombre de Google
            </button>
          )}

          <label className="block text-xs font-medium text-slate-500">
            Categoría
            <select
              value={rowCategory(row, bulkCategory)}
              onChange={(event) => {
                onChange({ categoryId: event.target.value })
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-normal text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 focus:outline-none"
            >
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {hasCandidates && (
        <div className="mt-2 flex gap-4">
          {row.discarded ? (
            <button
              type="button"
              onClick={() => {
                onChange({ discarded: false })
              }}
              className={LINK}
            >
              Recuperar
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  onChange({ discarded: true })
                }}
                className={LINK}
              >
                Descartar
              </button>
              {row.selectedId !== null && (row.candidates.length > 1 || row.fallback !== null) && (
                <button
                  type="button"
                  onClick={() => {
                    onChange({ selectedId: null })
                  }}
                  className={LINK}
                >
                  {row.candidates.length > 1 ? 'Elegir otra' : 'No es este'}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </li>
  )
})
