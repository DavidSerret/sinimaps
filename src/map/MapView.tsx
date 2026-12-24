/**
 * El mapa a pantalla completa.
 *
 * Pinta los spots guardados en IndexedDB. Aqui no se llama a Places: hacerlo
 * por marcador seria renderizar contenido de Places en masa.
 *
 * CUIDADO CON LA ALTURA, que no hay test que lo cubra:
 *
 * Cuando se le pasa `className`, el componente `Map` de vis.gl DESCARTA su
 * `style` interno, que es quien lleva `width: 100%` y `height: 100%`. La altura
 * pasa a depender por completo de las clases, y un mapa sin altura se colapsa a
 * un recuadro diminuto arriba a la izquierda.
 *
 * La cadena que la sostiene es esta, y hay que mantenerla entera:
 *
 *   App: `h-dvh` y una rejilla (altura definitiva)
 *     -> la celda del mapa, que se estira
 *       -> este `div`: `size-full`
 *         -> `Map`: `size-full`
 *
 * La celda encoge cuando crece la hoja o se abre un panel. Es a proposito: asi
 * el logo y los creditos de Google, que van al pie del mapa, nunca se tapan.
 *
 * Si algun ancestro nuevo se queda sin altura definida, los `100%` dejan de
 * resolver y el mapa se colapsa en silencio. Ademas, un mapa de tamano cero
 * nunca produce `getBounds()`, y el clusterer lanza al hacer `assert` sobre ese
 * valor, asi que un fallo de layout acaba en excepcion.
 */
import { Map, type MapCameraChangedEvent } from '@vis.gl/react-google-maps'
import { useCallback, useEffect, useRef, useState } from 'react'

import { useConnectivity } from '../connectivity/connectivityContext'
import { MapControls } from './MapControls'
import { MapUnavailable } from './MapUnavailable'
import { SpotMarkers } from './SpotMarkers'
import { readViewport, writeViewport } from './viewport'

/** Espera tras el ultimo movimiento antes de guardar el encuadre. */
const SAVE_DEBOUNCE_MS = 400

interface MapViewProps {
  mapId: string
  /** Se ha centrado el mapa en la posicion del usuario. */
  onLocated: () => void
}

export function MapView({ mapId, onLocated }: MapViewProps) {
  const { google } = useConnectivity()
  // Solo en el primer render: despues manda el mapa, no localStorage.
  const [initialViewport] = useState(readViewport)
  const saveTimer = useRef<number | undefined>(undefined)

  const handleCameraChanged = useCallback((event: MapCameraChangedEvent) => {
    const { center, zoom } = event.detail

    // Arrastrar dispara este evento en cada frame; solo interesa el reposo.
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => {
      writeViewport({ center, zoom })
    }, SAVE_DEBOUNCE_MS)
  }, [])

  useEffect(() => {
    return () => {
      window.clearTimeout(saveTimer.current)
    }
  }, [])

  if (google === 'failed') {
    return <MapUnavailable />
  }

  return (
    <div className="relative size-full">
      <Map
        mapId={mapId}
        defaultCenter={initialViewport.center}
        defaultZoom={initialViewport.zoom}
        onCameraChanged={handleCameraChanged}
        gestureHandling="greedy"
        disableDefaultUI
        // El zoom es nuestro: ver MapControls.
        zoomControl={false}
        streetViewControl={false}
        mapTypeControl={false}
        fullscreenControl={false}
        rotateControl={false}
        scaleControl={false}
        clickableIcons={false}
        reuseMaps
        className="size-full"
      >
        <SpotMarkers />
      </Map>

      <MapControls onLocated={onLocated} />
    </div>
  )
}
