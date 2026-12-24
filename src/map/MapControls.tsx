/**
 * Zoom y "centrar en mi ubicacion".
 *
 * El zoom no es el de Google porque su posicion se fija por JavaScript, no por
 * CSS, y aqui cambia con el breakpoint.
 *
 * En movil van en una fila arriba, que no se mueve. No siguen a la hoja, asi
 * que no dependen de su altura ni del arrastre: es la hoja la que tiene un tope
 * (`max-h` en SpotBottomSheet) que deja libre esta franja en cualquier posicion.
 * Si cambia el alto de la fila, hay que revisar ese tope.
 */
import { useMap } from '@vis.gl/react-google-maps'
import { Minus, Plus } from 'lucide-react'

import { GeolocateButton } from './GeolocateButton'
import { MAP_BUTTON } from './mapButton'

interface MapControlsProps {
  onLocated: () => void
}

export function MapControls({ onLocated }: MapControlsProps) {
  const map = useMap()

  const zoomBy = (delta: number) => {
    const zoom = map?.getZoom()
    if (zoom !== undefined) {
      map?.setZoom(zoom + delta)
    }
  }

  return (
    <div
      role="group"
      aria-label="Controles del mapa"
      className="absolute top-2 right-2 z-20 flex gap-2 sm:top-auto sm:right-4 sm:bottom-6 sm:flex-col"
    >
      <GeolocateButton onLocated={onLocated} />
      <button
        type="button"
        onClick={() => {
          zoomBy(1)
        }}
        aria-label="Acercar"
        title="Acercar"
        className={MAP_BUTTON}
      >
        <Plus aria-hidden className="size-5" />
      </button>
      <button
        type="button"
        onClick={() => {
          zoomBy(-1)
        }}
        aria-label="Alejar"
        title="Alejar"
        className={MAP_BUTTON}
      >
        <Minus aria-hidden className="size-5" />
      </button>
    </div>
  )
}
