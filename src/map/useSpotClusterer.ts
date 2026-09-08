/**
 * Integracion con @googlemaps/markerclusterer, aislada aqui.
 *
 * El ciclo de vida es lo delicado. Dos efectos separados a proposito:
 *
 * 1. Crear el clusterer depende SOLO del mapa. Si dependiera tambien de los
 *    marcadores, se recrearia cada vez que cambia un spot y cada instancia
 *    dejaria atras sus marcadores en el mapa: son los "marcadores fantasma"
 *    que se van acumulando.
 * 2. Sincronizar marcadores depende de la lista. Limpia y vuelve a anadir, sin
 *    tocar la instancia.
 *
 * El clusterer va en una ref y no en estado porque no se pinta: guardarlo con
 * `useState` obligaria a un `setState` dentro de un efecto y a un render extra
 * sin motivo. Los efectos se ejecutan en orden de declaracion, asi que cuando
 * el mapa aparece, el segundo efecto ya encuentra la instancia creada.
 */
import { MarkerClusterer, type Marker } from '@googlemaps/markerclusterer'
import { useEffect, useRef } from 'react'

/**
 * Agrupa marcadores en el mapa dado.
 *
 * @param map     Instancia del mapa, o `null` mientras carga.
 * @param markers Marcadores a agrupar. Debe estar memoizado: si llega un array
 *                nuevo en cada render, se resincroniza sin parar.
 */
export function useSpotClusterer(map: google.maps.Map | null, markers: readonly Marker[]): void {
  const clustererRef = useRef<MarkerClusterer | null>(null)

  useEffect(() => {
    if (map === null) {
      return
    }

    const clusterer = new MarkerClusterer({ map })
    clustererRef.current = clusterer

    return () => {
      // Sin esto, los marcadores de esta instancia se quedan en el mapa.
      clusterer.clearMarkers()
      clusterer.setMap(null)
      clustererRef.current = null
    }
  }, [map])

  useEffect(() => {
    const clusterer = clustererRef.current
    if (clusterer === null) {
      return
    }

    clusterer.clearMarkers()
    if (markers.length > 0) {
      clusterer.addMarkers([...markers])
    }
  }, [map, markers])
}
