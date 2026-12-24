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
import type { NamedPlace } from './spots/importList'
import { addNamedPlaces } from './spots/importList'
import type { SheetHeight } from './spots/sheetSnap'
import { TakeoutFlow } from './takeout/TakeoutFlow'

/** `places` alimenta el buscador del alta de spots. */
const GOOGLE_MAPS_LIBRARIES = ['places']

/** Las formas de anadir spots. */
type Flow = 'add' | 'paste' | 'takeout'

export default function App() {
  const result = readMapConfig()
  // Los paneles de alta se excluyen entre si y se abren desde varios sitios.
  const [flow, setFlow] = useState<Flow | null>(null)
  // La lista del importador por pegado. Vive aqui porque el de Takeout le pasa
  // los sitios que no trae identificados.
  const [draft, setDraft] = useState('')
  // Las etiquetas y notas de esos sitios, que no caben en el texto.
  const [namedPlaces, setNamedPlaces] = useState<ReadonlyMap<string, NamedPlace>>(new Map())
  const [sheet, setSheet] = useState<SheetHeight>('half')

  const setOpen = (target: Flow) => (open: boolean) => {
    setFlow(open ? target : null)
  }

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
            {/* El mapa ocupa lo que dejan libre los paneles y nunca queda debajo:
                Google exige que su logo y sus creditos se vean siempre. En movil
                son dos filas, mapa y hoja; en escritorio, tres columnas. En las
                pantallas estrechas los paneles derechos se ponen sobre la lista. */}
            <div className="relative grid h-dvh w-full grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto] overflow-hidden bg-slate-200 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:grid-rows-[minmax(0,1fr)]">
              <div className="relative col-start-1 row-start-1 min-h-0 min-w-0 sm:col-start-2">
                <MapView
                  mapId={result.config.mapId}
                  onLocated={() => {
                    setSheet('closed')
                  }}
                />
                <ConnectionBadge />
              </div>
              <SpotsPanel
                snap={sheet}
                onSnapChange={setSheet}
                onAddSpot={() => {
                  setFlow('add')
                }}
              />
              <AddSpotFlow
                open={flow === 'add'}
                onOpenChange={setOpen('add')}
                onImportList={() => {
                  setFlow('paste')
                }}
                onImportTakeout={() => {
                  setFlow('takeout')
                }}
              />
              <ImportListFlow
                open={flow === 'paste'}
                onOpenChange={setOpen('paste')}
                draft={draft}
                onDraftChange={setDraft}
                namedPlaces={namedPlaces}
              />
              <TakeoutFlow
                open={flow === 'takeout'}
                onOpenChange={setOpen('takeout')}
                onResolveByName={(places) => {
                  setNamedPlaces((current) => addNamedPlaces(current, places))
                  setDraft((current) =>
                    [current, ...places.map((place) => place.text)]
                      .filter((line) => line !== '')
                      .join('\n'),
                  )
                  setFlow('paste')
                }}
              />
              {/* Se abre sola cuando hay seleccion, venga de la lista o del mapa. */}
              <SpotDetail />
            </div>
          </FilteredSpotsProvider>
        </SpotSelectionProvider>
      </ConnectivityProvider>
    </APIProvider>
  )
}
