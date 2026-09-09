/**
 * Marcadores de los spots guardados.
 *
 * AQUI NO SE LLAMA A PLACES. Ni una vez. El nombre, la categoria y las
 * coordenadas salen de IndexedDB. Pedir Place Details por marcador seria
 * renderizar contenido de Places en masa: rompe la restriccion de DECISIONS.md y
 * multiplica la factura por el numero de spots visibles. Place Details se
 * llama solo al abrir la ficha de un spot, que es otro paso.
 *
 * Cada marcador se renderiza con `SpotMarker`, que vive en su propio fichero
 * por un motivo que no es cosmetico: su callback ref debe ser estable o React
 * entra en un bucle de renders. Esta explicado alli.
 */
import type { Marker } from '@googlemaps/markerclusterer'
import { useMap } from '@vis.gl/react-google-maps'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { useCategories } from '../db/hooks'
import type { Category, Spot, Uuid } from '../db/types'
import { useFilteredSpots } from '../spots/filteredSpotsContext'
import { useSpotSelection } from '../spots/selectionContext'
import { SpotMarker } from './SpotMarker'
import { useSpotClusterer } from './useSpotClusterer'

/** Zoom minimo al volar a un spot: mas lejos no se distingue cual es. */
const FLY_TO_ZOOM = 16

const FALLBACK_COLOR = '#94a3b8'

/**
 * Un spot solo se puede pintar si sus coordenadas son numeros reales.
 *
 * No es paranoia gratuita: ante un marcador sin posicion valida el clusterer
 * acaba en `new google.maps.LatLng(null)`, que lanza. Un unico spot con datos
 * corruptos tumbaria el mapa entero, asi que se descarta ese spot y los demas
 * se siguen pintando.
 */
function hasDrawableCoords(spot: Spot): boolean {
  return (
    Number.isFinite(spot.lat) &&
    Number.isFinite(spot.lng) &&
    spot.lat >= -90 &&
    spot.lat <= 90 &&
    spot.lng >= -180 &&
    spot.lng <= 180
  )
}

export function SpotMarkers() {
  const map = useMap()
  // El mismo conjunto que ve la lista: por construccion no puede haber un
  // marcador visible que no este en la lista ni al reves.
  const { spots } = useFilteredSpots()
  const categories = useCategories()
  const { selection, hoveredSpotId, selectFromMap } = useSpotSelection()

  // Las instancias reales de AdvancedMarkerElement, que es lo que agrupa el
  // clusterer. Se recogen por ref segun React las va montando.
  const [markers, setMarkers] = useState<Record<Uuid, Marker>>({})

  const handleMarkerRef = useCallback((marker: Marker | null, spotId: Uuid) => {
    setMarkers((current) => {
      if (marker === null) {
        if (!Object.hasOwn(current, spotId)) {
          return current
        }
        const { [spotId]: _removed, ...rest } = current
        return rest
      }

      if (current[spotId] === marker) {
        return current
      }
      return { ...current, [spotId]: marker }
    })
  }, [])

  const drawableSpots = useMemo(() => (spots ?? []).filter(hasDrawableCoords), [spots])

  const markerList = useMemo(() => Object.values(markers), [markers])
  useSpotClusterer(map, markerList)

  const categoriesById = useMemo(() => {
    const index = new Map<Uuid, Category>()
    for (const category of categories ?? []) {
      index.set(category.id, category)
    }
    return index
  }, [categories])

  // Volar solo cuando la seleccion viene de la lista: si viniera del propio
  // mapa, recentraria bajo el dedo del usuario nada mas pulsar.
  const flyNonce = selection?.origin === 'list' ? selection.nonce : null
  const flyTarget = selection?.origin === 'list' ? selection.spotId : null

  useEffect(() => {
    if (map === null || flyTarget === null || flyNonce === null) {
      return
    }

    const spot = drawableSpots.find((candidate) => candidate.id === flyTarget)
    if (spot === undefined) {
      return
    }

    map.panTo({ lat: spot.lat, lng: spot.lng })
    const zoom = map.getZoom()
    if (zoom === undefined || zoom < FLY_TO_ZOOM) {
      map.setZoom(FLY_TO_ZOOM)
    }
    // `drawableSpots` fuera de deps a proposito: solo debe volar cuando cambia
    // la seleccion, no cada vez que se edita cualquier spot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, flyTarget, flyNonce])

  return (
    <>
      {drawableSpots.map((spot) => {
        const category = categoriesById.get(spot.categoryId)

        return (
          <SpotMarker
            key={spot.id}
            spotId={spot.id}
            lat={spot.lat}
            lng={spot.lng}
            name={spot.name}
            visited={spot.visited}
            color={category?.color ?? FALLBACK_COLOR}
            iconName={category?.icon}
            highlighted={hoveredSpotId === spot.id || selection?.spotId === spot.id}
            onMarkerRef={handleMarkerRef}
            onSelect={selectFromMap}
          />
        )
      })}
    </>
  )
}
