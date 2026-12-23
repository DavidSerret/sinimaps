/** Primer paso de la importacion: pegar la lista y ver donde se va a buscar. */
import { MapPinned, TriangleAlert } from 'lucide-react'

import type { SearchArea } from '../lib/geo'
import { boxSizeKm, formatKm } from '../lib/geo'
import { MAX_LINES, parseList } from './importList'

/** A partir de este ancho el sesgo ya no distingue una ciudad de otra. */
const WIDE_AREA_KM = 300

export function AreaSummary({ area }: { area: SearchArea }) {
  const { width, height } = boxSizeKm(area.bounds)
  return (
    <>
      {formatKm(width)} × {formatKm(height)} alrededor de {area.center.lat.toFixed(3)},{' '}
      {area.center.lng.toFixed(3)}
    </>
  )
}

interface ImportPasteStepProps {
  text: string
  onTextChange: (text: string) => void
  /** `null` si el mapa no esta disponible. */
  area: SearchArea | null
  /** `false` si no se puede buscar en Google ahora mismo. */
  canSearch: boolean
  onContinue: (queries: string[], area: SearchArea) => void
}

export function ImportPasteStep({
  text,
  onTextChange,
  area,
  canSearch,
  onContinue,
}: ImportPasteStepProps) {
  const { queries, overflow, repeated } = parseList(text)
  const tooWide = area !== null && boxSizeKm(area.bounds).width > WIDE_AREA_KM

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <div>
        <label htmlFor="import-list" className="block text-sm font-medium text-slate-700">
          Sitios, uno por línea
        </label>
        <textarea
          id="import-list"
          value={text}
          onChange={(event) => {
            onTextChange(event.target.value)
          }}
          rows={10}
          autoFocus
          placeholder={'Batu Caves\nCentral Market\nVillage Park Restaurant'}
          className="mt-1 w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 focus:outline-none"
        />
        <p className="mt-1 text-xs text-slate-500">
          {queries.length === 1 ? '1 búsqueda' : `${String(queries.length)} búsquedas`} en Google
          {repeated > 0 && ` · ${String(repeated)} repetidas omitidas`}
        </p>
      </div>

      {overflow.length > 0 && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
        >
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <span>
            El máximo son {MAX_LINES} sitios por importación. Se buscarán los {MAX_LINES} primeros;
            los {overflow.length} restantes quedarán aquí para la siguiente.
          </span>
        </p>
      )}

      <section
        aria-label="Zona de referencia"
        className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-600"
      >
        <MapPinned aria-hidden className="mt-0.5 size-4 shrink-0 text-slate-400" />
        {area === null ? (
          <p>El mapa no está disponible, y sin él no se sabe dónde buscar.</p>
        ) : (
          <div>
            <p className="font-medium text-slate-700">Se busca cerca de lo que muestra el mapa</p>
            <p className="mt-0.5">
              <AreaSummary area={area} />
            </p>
            <p className={`mt-1 text-xs ${tooWide ? 'font-medium text-amber-800' : ''}`}>
              {tooWide
                ? 'La zona es muy amplia y saldrán sitios de muchas ciudades. Acerca el mapa antes de seguir.'
                : 'Mueve el mapa para cambiar la zona. Si cierras este panel, tu lista no se pierde.'}
            </p>
          </div>
        )}
      </section>

      <button
        type="button"
        disabled={!canSearch || area === null || queries.length === 0}
        onClick={() => {
          if (area !== null) {
            onContinue(queries, area)
          }
        }}
        className="mt-auto rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
      >
        Buscar y revisar
      </button>
    </div>
  )
}
