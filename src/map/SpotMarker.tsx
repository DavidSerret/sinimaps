/**
 * Un marcador. Existe como componente propio por una razon concreta.
 *
 * POR QUE NO SE INLINEA EN SpotMarkers:
 *
 * El `ref` de un marcador tiene que llamar a `onMarkerRef(marker, spotId)`, y
 * eso necesita cerrar sobre el id del spot. Escrito dentro del `map()` del
 * padre seria una funcion nueva en cada render, y React, cuando la identidad
 * de un callback ref cambia, lo desmonta y lo vuelve a montar: llama al
 * anterior con `null` y al nuevo con el elemento.
 *
 * Como ese callback hace `setState`, cada render provocaba dos actualizaciones
 * de estado, que provocaban otro render, que creaba refs nuevos... hasta que
 * React aborta con "Maximum update depth exceeded", nadie captura la excepcion
 * y el arbol entero se desmonta dejando la pantalla en blanco.
 *
 * Con un componente propio, `useCallback` ata el ref a `[onMarkerRef, spotId]`,
 * ambos estables, asi que React ya no lo reengancha y no hay bucle.
 *
 * De paso, `memo` con solo primitivas y callbacks estables evita repintar
 * doscientos pines cada vez que el raton pasa por uno.
 */
import type { Marker } from '@googlemaps/markerclusterer'
import { AdvancedMarker } from '@vis.gl/react-google-maps'
import { memo, useCallback } from 'react'

import type { Uuid } from '../db/types'
import { SpotPin } from './SpotPin'

interface SpotMarkerProps {
  spotId: Uuid
  lat: number
  lng: number
  name: string
  visited: boolean
  color: string
  iconName: string | undefined
  highlighted: boolean
  onMarkerRef: (marker: Marker | null, spotId: Uuid) => void
  onSelect: (spotId: Uuid) => void
}

function SpotMarkerContent({
  spotId,
  lat,
  lng,
  name,
  visited,
  color,
  iconName,
  highlighted,
  onMarkerRef,
  onSelect,
}: SpotMarkerProps) {
  const handleRef = useCallback(
    (marker: Marker | null) => {
      onMarkerRef(marker, spotId)
    },
    [onMarkerRef, spotId],
  )

  const handleClick = useCallback(() => {
    onSelect(spotId)
  }, [onSelect, spotId])

  return (
    <AdvancedMarker
      ref={handleRef}
      position={{ lat, lng }}
      title={name}
      zIndex={highlighted ? 1 : null}
      onClick={handleClick}
    >
      <SpotPin color={color} iconName={iconName} visited={visited} highlighted={highlighted} />
    </AdvancedMarker>
  )
}

export const SpotMarker = memo(SpotMarkerContent)
