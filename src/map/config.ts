/**
 * Lectura y validacion de la configuracion del mapa.
 *
 * Si falta una variable, la app NO debe renderizar un mapa a medias: Google
 * pinta un canvas gris con un error de consola que no dice nada util. En su
 * lugar se muestra `MissingConfigScreen` con las instrucciones concretas.
 */

/** Variable de entorno ausente, con el contexto para poder arreglarlo. */
export interface MissingVariable {
  name: string
  purpose: string
  howTo: string
}

export interface MapConfig {
  apiKey: string
  mapId: string
}

export type MapConfigResult =
  { ok: true; config: MapConfig } | { ok: false; missing: MissingVariable[] }

function readVariable(value: string | undefined): string {
  return value === undefined ? '' : value.trim()
}

export function readMapConfig(): MapConfigResult {
  const apiKey = readVariable(import.meta.env.VITE_GOOGLE_MAPS_API_KEY)
  const mapId = readVariable(import.meta.env.VITE_GOOGLE_MAPS_MAP_ID)

  const missing: MissingVariable[] = []

  if (apiKey === '') {
    missing.push({
      name: 'VITE_GOOGLE_MAPS_API_KEY',
      purpose: 'Carga la Google Maps JavaScript API y, mas adelante, Places.',
      howTo:
        'Consola de Google Cloud > APIs y servicios > Credenciales > Crear credenciales > ' +
        'Clave de API. Habilita ademas "Maps JavaScript API" y "Places API (New)".',
    })
  }

  if (mapId === '') {
    missing.push({
      name: 'VITE_GOOGLE_MAPS_MAP_ID',
      purpose:
        'Identifica un estilo de mapa vectorial. Los marcadores avanzados (AdvancedMarker) ' +
        'solo funcionan sobre un Map ID vectorial.',
      howTo:
        'Consola de Google Cloud > Google Maps Platform > Estilos de mapa > Crear ID de mapa, ' +
        'con tipo JavaScript y renderizacion Vectorial.',
    })
  }

  if (missing.length > 0) {
    return { ok: false, missing }
  }

  return { ok: true, config: { apiKey, mapId } }
}
