/**
 * El mapa a pantalla completa.
 *
 * Todavia no pinta ningun spot de la base de datos: eso llega en el paso 5.
 */
import {
  ControlPosition,
  Map,
  MapControl,
  type MapCameraChangedEvent,
} from '@vis.gl/react-google-maps'
import { useCallback, useEffect, useRef, useState } from 'react'

import { GeolocateButton } from './GeolocateButton'
import { readViewport, writeViewport } from './viewport'

/** Espera tras el ultimo movimiento antes de guardar el encuadre. */
const SAVE_DEBOUNCE_MS = 400

interface MapViewProps {
  mapId: string
}

export function MapView({ mapId }: MapViewProps) {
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

  return (
    <div className="h-dvh w-full">
      <Map
        mapId={mapId}
        defaultCenter={initialViewport.center}
        defaultZoom={initialViewport.zoom}
        onCameraChanged={handleCameraChanged}
        gestureHandling="greedy"
        disableDefaultUI
        zoomControl
        streetViewControl={false}
        mapTypeControl={false}
        fullscreenControl={false}
        rotateControl={false}
        scaleControl={false}
        clickableIcons={false}
        reuseMaps
        className="size-full"
      />

      <MapControl position={ControlPosition.RIGHT_BOTTOM}>
        <GeolocateButton />
      </MapControl>
    </div>
  )
}
