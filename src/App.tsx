import { APIProvider } from '@vis.gl/react-google-maps'

import { MapView } from './map/MapView'
import { MissingConfigScreen } from './map/MissingConfigScreen'
import { readMapConfig } from './map/config'
import { AddSpotFlow } from './spots/AddSpotFlow'

/** `places` alimenta el buscador del alta de spots. */
const GOOGLE_MAPS_LIBRARIES = ['places']

export default function App() {
  const result = readMapConfig()

  if (!result.ok) {
    return <MissingConfigScreen missing={result.missing} />
  }

  return (
    <APIProvider apiKey={result.config.apiKey} libraries={GOOGLE_MAPS_LIBRARIES}>
      <div className="relative h-dvh w-full overflow-hidden">
        <MapView mapId={result.config.mapId} />
        <AddSpotFlow />
      </div>
    </APIProvider>
  )
}
