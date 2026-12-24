import { APIProvider } from '@vis.gl/react-google-maps'
import { useState } from 'react'

import { ConnectionBadge } from './connectivity/ConnectionBadge'
import { ConnectivityProvider } from './connectivity/ConnectivityProvider'
import { MapView } from './map/MapView'
import { MissingConfigScreen } from './map/MissingConfigScreen'
import { readMapConfig } from './map/config'
import { CoordsSweeper } from './places/CoordsSweeper'
import { AddSpotFlow } from './spots/AddSpotFlow'
import { ImportListFlow } from './spots/ImportListFlow'
import { FilteredSpotsProvider } from './spots/FilteredSpotsProvider'
import { SpotDetail } from './spots/SpotDetail'
import { SpotsPanel } from './spots/SpotsPanel'
import { SpotSelectionProvider } from './spots/SpotSelectionProvider'

/** `places` alimenta el buscador del alta de spots. */
const GOOGLE_MAPS_LIBRARIES = ['places']

export default function App() {
  const result = readMapConfig()
  // Vive aqui porque lo abren varios sitios: los botones del panel y el estado
  // vacio de la lista.
  const [addingSpot, setAddingSpot] = useState(false)
  const [importing, setImporting] = useState(false)

  if (!result.ok) {
    return <MissingConfigScreen missing={result.missing} />
  }

  return (
    <APIProvider apiKey={result.config.apiKey} libraries={GOOGLE_MAPS_LIBRARIES}>
      <ConnectivityProvider>
        <CoordsSweeper />
        <SpotSelectionProvider>
          {/* Va por dentro de la seleccion: al filtrar necesita poder deseleccionar
              un spot que deje de verse. */}
          <FilteredSpotsProvider>
            <div className="relative h-dvh w-full overflow-hidden">
              <MapView mapId={result.config.mapId} />
              <ConnectionBadge />
              <SpotsPanel
                onAddSpot={() => {
                  setImporting(false)
                  setAddingSpot(true)
                }}
              />
              <AddSpotFlow
                open={addingSpot}
                onOpenChange={setAddingSpot}
                onImportList={() => {
                  setAddingSpot(false)
                  setImporting(true)
                }}
              />
              <ImportListFlow open={importing} onOpenChange={setImporting} />
              {/* Se abre sola cuando hay seleccion, venga de la lista o del mapa. */}
              <SpotDetail />
            </div>
          </FilteredSpotsProvider>
        </SpotSelectionProvider>
      </ConnectivityProvider>
    </APIProvider>
  )
}
