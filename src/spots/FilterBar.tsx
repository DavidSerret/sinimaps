/**
 * Barra de filtros sobre la lista.
 *
 * En escritorio va desplegada. En movil se pliega en un desplegable, porque
 * ocupando la mitad de la hoja no queda sitio para los resultados, que es lo
 * que se ha venido a ver.
 *
 * El contador de resultados esta siempre visible, plegada o no: es la unica
 * pista de que hay un filtro recortando lo que se ve.
 */
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { useState } from 'react'

import { useCategories } from '../db/hooks'
import { CategoryIcon } from './CategoryIcon'
import { useFilteredSpots } from './filteredSpotsContext'
import type { VisitedFilter } from './filters'

const VISITED_OPTIONS: { value: VisitedFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'visited', label: 'Visitados' },
  { value: 'pending', label: 'Pendientes' },
]

function chipClass(selected: boolean): string {
  return `rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
    selected
      ? 'border-sky-600 bg-sky-600 text-white'
      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
  }`
}

export function FilterBar() {
  const { spots, total, availableTags, filters } = useFilteredSpots()
  const categories = useCategories()
  const [expanded, setExpanded] = useState(false)

  const shown = spots?.length
  const counter =
    shown === undefined || total === undefined
      ? 'Cargando spots...'
      : `${String(shown)} de ${String(total)} spots`

  return (
    <div className="border-b border-slate-200 bg-white">
      <div className="flex items-center gap-2 px-3 py-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Buscar en mis spots</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            value={filters.filters.search}
            onChange={(event) => {
              filters.setSearch(event.target.value)
            }}
            placeholder="Buscar por nombre o notas"
            className="w-full rounded-lg border border-slate-300 py-1.5 pr-2 pl-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 focus:outline-none"
          />
        </label>

        {/* El desplegable solo existe en movil; en escritorio hay sitio. */}
        <button
          type="button"
          onClick={() => {
            setExpanded((current) => !current)
          }}
          aria-expanded={expanded}
          aria-label="Filtros"
          className={`shrink-0 rounded-lg border p-1.5 sm:hidden ${
            filters.active
              ? 'border-sky-600 bg-sky-50 text-sky-700'
              : 'border-slate-300 text-slate-600'
          }`}
        >
          <SlidersHorizontal aria-hidden className="size-4" />
        </button>
      </div>

      <div className={`${expanded ? 'block' : 'hidden'} space-y-3 px-3 pb-3 sm:block`}>
        <div>
          <p className="mb-1.5 text-xs font-medium text-slate-500">Categoría</p>
          <ul className="flex flex-wrap gap-1.5">
            {(categories ?? []).map((category) => {
              const selected = filters.filters.categoryIds.includes(category.id)
              return (
                <li key={category.id}>
                  <button
                    type="button"
                    onClick={() => {
                      filters.toggleCategory(category.id)
                    }}
                    aria-pressed={selected}
                    className={`flex items-center gap-1.5 ${chipClass(selected)}`}
                  >
                    <CategoryIcon name={category.icon} className="size-3.5" />
                    {category.label}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>

        {availableTags.length > 0 && (
          <div>
            <p className="mb-1.5 text-xs font-medium text-slate-500">
              Etiquetas <span className="font-normal text-slate-400">(suman, no sustituyen)</span>
            </p>
            <ul className="flex flex-wrap gap-1.5">
              {availableTags.map((tag) => {
                const selected = filters.filters.tags.includes(tag)
                return (
                  <li key={tag}>
                    <button
                      type="button"
                      onClick={() => {
                        filters.toggleTag(tag)
                      }}
                      aria-pressed={selected}
                      className={chipClass(selected)}
                    >
                      {tag}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        <div>
          <p className="mb-1.5 text-xs font-medium text-slate-500">Estado</p>
          <div role="group" aria-label="Estado" className="flex flex-wrap gap-1.5">
            {VISITED_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  filters.setVisited(option.value)
                }}
                aria-pressed={filters.filters.visited === option.value}
                className={chipClass(filters.filters.visited === option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 px-3 pb-2">
        <p className="text-xs text-slate-500">{counter}</p>

        {/* Solo aparece si hay algo que limpiar. */}
        {filters.active && (
          <button
            type="button"
            onClick={filters.clearAll}
            className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-sky-700 hover:bg-sky-50"
          >
            <X aria-hidden className="size-3.5" />
            Limpiar filtros
          </button>
        )}
      </div>
    </div>
  )
}
