import { APIProvider } from '@vis.gl/react-google-maps'

import { MapView } from './map/MapView'
import { MissingConfigScreen } from './map/MissingConfigScreen'
import { readMapConfig } from './map/config'

/** Se carga ya `places`: el buscador de lugares llega en el paso siguiente. */
const GOOGLE_MAPS_LIBRARIES = ['places']

export default function App() {
  const result = readMapConfig()

  if (!result.ok) {
    return <MissingConfigScreen missing={result.missing} />
  }

  return (
    <APIProvider apiKey={result.config.apiKey} libraries={GOOGLE_MAPS_LIBRARIES}>
      <MapView mapId={result.config.mapId} />
    </APIProvider>
  )
}
