/**
 * Lista de spots guardados.
 *
 * Solo datos de IndexedDB: mi nombre, mi categoria, mis etiquetas. Aqui no se
 * llama a Places.
 *
 * Es el mismo componente en escritorio y en movil; lo que cambia es el envase
 * (panel lateral o bottom sheet), no el contenido.
 */
import { Check, MapPin, Plus, SearchX } from 'lucide-react'
import { useEffect, useRef } from 'react'

import { isDegraded, useConnectivity } from '../connectivity/connectivityContext'
import { useCategories } from '../db/hooks'
import type { Category, Uuid } from '../db/types'
import { CategoryIcon } from './CategoryIcon'
import { PoweredByGoogle } from './PoweredByGoogle'
import { useFilteredSpots } from './filteredSpotsContext'
import { useSpotSelection } from './selectionContext'

interface SpotListProps {
  onAddSpot: () => void
}

export function SpotList({ onAddSpot }: SpotListProps) {
  const { spots, total, filters } = useFilteredSpots()
  const categories = useCategories()
  // Sin mapa, la posicion solo se puede consultar aqui.
  const showPosition = isDegraded(useConnectivity())
  const { selection, hoveredSpotId, selectFromList, setHoveredSpotId } = useSpotSelection()

  const itemRefs = useRef(new Map<Uuid, HTMLLIElement>())

  // Solo se hace scroll cuando la seleccion viene del mapa. Si viniera de la
  // propia lista, el elemento ya esta a la vista y saltaria bajo el cursor.
  const scrollNonce = selection?.origin === 'map' ? selection.nonce : null
  const scrollTarget = selection?.origin === 'map' ? selection.spotId : null

  useEffect(() => {
    if (scrollTarget === null || scrollNonce === null) {
      return
    }

    const element = itemRefs.current.get(scrollTarget)
    // jsdom no implementa scrollIntoView, y un navegador antiguo tampoco.
    if (element !== undefined && typeof element.scrollIntoView === 'function') {
      element.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
  }, [scrollTarget, scrollNonce])

  if (spots === undefined) {
    return <p className="p-4 text-sm text-slate-500">Cargando spots...</p>
  }

  // Dos vacios distintos, que no deben confundirse: no tener nada guardado
  // pide dar de alta el primero, mientras que tener spots y que ninguno pase el
  // filtro pide aflojar el filtro. Con el mismo mensaje, el segundo caso parece
  // que se han perdido los datos.
  if (spots.length === 0 && total !== undefined && total > 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 p-8 text-center">
        <SearchX aria-hidden className="size-8 text-slate-300" />
        <div>
          <p className="font-medium text-slate-700">Ningún spot pasa el filtro</p>
          <p className="mt-1 text-sm text-slate-500">
            Tienes {total} spots guardados, pero ninguno cumple lo que has pedido.
          </p>
        </div>
        <button
          type="button"
          onClick={filters.clearAll}
          className="mt-1 rounded-full border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Limpiar filtros
        </button>
      </div>
    )
  }

  if (spots.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 p-8 text-center">
        <MapPin aria-hidden className="size-8 text-slate-300" />
        <div>
          <p className="font-medium text-slate-700">Todavía no hay spots</p>
          <p className="mt-1 text-sm text-slate-500">
            Busca un sitio y guárdalo con tus notas para verlo aquí y en el mapa.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddSpot}
          className="mt-1 flex items-center gap-2 rounded-full bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700"
        >
          <Plus aria-hidden className="size-4" />
          Añadir el primero
        </button>
      </div>
    )
  }

  const categoriesById = new Map<Uuid, Category>((categories ?? []).map((c) => [c.id, c]))

  return (
    <>
      <ul className="divide-y divide-slate-100">
        {spots.map((spot) => {
          const category = categoriesById.get(spot.categoryId)
          const active = selection?.spotId === spot.id || hoveredSpotId === spot.id

          return (
            <li
              key={spot.id}
              ref={(element) => {
                if (element === null) {
                  itemRefs.current.delete(spot.id)
                } else {
                  itemRefs.current.set(spot.id, element)
                }
              }}
            >
              <button
                type="button"
                onClick={() => {
                  selectFromList(spot.id)
                }}
                onMouseEnter={() => {
                  setHoveredSpotId(spot.id)
                }}
                onMouseLeave={() => {
                  setHoveredSpotId(null)
                }}
                aria-current={selection?.spotId === spot.id ? 'true' : undefined}
                className={`flex w-full items-start gap-3 p-3 text-left transition-colors ${
                  active ? 'bg-sky-50' : 'hover:bg-slate-50'
                }`}
              >
                <span
                  aria-hidden
                  className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full"
                  style={{ backgroundColor: category?.color ?? '#94a3b8' }}
                >
                  <CategoryIcon name={category?.icon} className="size-4 text-white" />
                </span>

                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-medium text-slate-900">{spot.name}</span>
                    {spot.visited && (
                      <span className="flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                        <Check aria-hidden className="size-3" />
                        Visitado
                      </span>
                    )}
                  </span>

                  <span className="mt-0.5 block text-sm text-slate-500">
                    {category?.label ?? 'Sin categoría'}
                  </span>

                  {showPosition && (
                    <span className="mt-0.5 block text-xs text-slate-500 tabular-nums">
                      {spot.lat.toFixed(5)}, {spot.lng.toFixed(5)}
                    </span>
                  )}

                  {spot.tags.length > 0 && (
                    <span className="mt-1.5 flex flex-wrap gap-1">
                      {spot.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600"
                        >
                          {tag}
                        </span>
                      ))}
                    </span>
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {showPosition && (
        <div className="px-3 py-2">
          <PoweredByGoogle />
        </div>
      )}
    </>
  )
}
