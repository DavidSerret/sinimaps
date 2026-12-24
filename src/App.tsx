import { APIProvider } from '@vis.gl/react-google-maps'
import { useState } from 'react'

import { AccountPanel } from './auth/AccountPanel'
import { AuthProvider } from './auth/AuthProvider'
import type { AuthCallback } from './auth/callback'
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
import type { SheetHeight } from './spots/sheetSnap'
import { SyncBadge } from './sync/SyncBadge'
import { SyncProvider } from './sync/SyncProvider'
import { TakeoutFlow } from './takeout/TakeoutFlow'

/** `places` alimenta el buscador del alta de spots. */
const GOOGLE_MAPS_LIBRARIES = ['places']

/** Los paneles que se abren junto al mapa. */
type Flow = 'add' | 'paste' | 'takeout' | 'account'

interface AppProps {
  /** Lo que traia la direccion si se vuelve de Google o del correo de recuperacion. */
  authCallback?: AuthCallback | null
}

export default function App({ authCallback = null }: AppProps) {
  const result = readMapConfig()
  // Los paneles se excluyen entre si y se abren desde varios sitios. Al volver de
  // Google o del correo se abre la cuenta, para ver como ha ido.
  const [flow, setFlow] = useState<Flow | null>(authCallback === null ? null : 'account')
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
        <AuthProvider callback={authCallback}>
          <SyncProvider>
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
                    <div className="pointer-events-none absolute top-3 left-3 z-20 flex max-w-[calc(100%-1.5rem)] flex-col items-start gap-2 *:pointer-events-auto">
                      <ConnectionBadge />
                      <SyncBadge
                        onOpen={() => {
                          setFlow('account')
                        }}
                      />
                    </div>
                  </div>
                  <SpotsPanel
                    snap={sheet}
                    onSnapChange={setSheet}
                    onAddSpot={() => {
                      setFlow('add')
                    }}
                    onOpenAccount={() => {
                      setFlow('account')
                    }}
                  />
                  <AccountPanel
                    open={flow === 'account'}
                    onClose={() => {
                      setFlow(null)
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
                  <ImportListFlow open={flow === 'paste'} onOpenChange={setOpen('paste')} />
                  <TakeoutFlow open={flow === 'takeout'} onOpenChange={setOpen('takeout')} />
                  {/* Se abre sola cuando hay seleccion, venga de la lista o del mapa. */}
                  <SpotDetail />
                </div>
              </FilteredSpotsProvider>
            </SpotSelectionProvider>
          </SyncProvider>
        </AuthProvider>
      </ConnectivityProvider>
    </APIProvider>
  )
}
