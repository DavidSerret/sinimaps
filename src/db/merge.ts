/**
 * Que version de un registro gana: siempre la ultima escritura.
 *
 * La usan la sincronizacion y la importacion de copias. El servidor aplica la
 * misma regla en `supabase/migrations/`; si cambia aqui, tiene que cambiar alli.
 */
import type { RowBase, SpotRow } from './rows'

/** A igualdad de reloj, quien gana. */
export type Tie = 'local' | 'incoming'

function incomingWins(local: number, incoming: number, tie: Tie): boolean {
  return incoming > local || (incoming === local && tie === 'incoming')
}

export function mergeRow<Row extends RowBase>(local: Row, incoming: Row, tie: Tie): Row {
  return incomingWins(local.updatedAt, incoming.updatedAt, tie) ? incoming : local
}

/**
 * Un spot tiene dos relojes. `updatedAt` decide lo que escribe el usuario y
 * `coordsUpdatedAt` lo que cambia el refresco automatico, de modo que ninguno de
 * los dos pisa al otro.
 */
export function mergeSpotRow(local: SpotRow, incoming: SpotRow, tie: Tie): SpotRow {
  const content = mergeRow(local, incoming, tie)
  // De otro sitio, las coordenadas del que pierde no valen para el que gana.
  if (local.googlePlaceId !== incoming.googlePlaceId) {
    return content
  }
  const { lat, lng, coordsFetchedAt, placeMissingSince, coordsUpdatedAt } = incomingWins(
    local.coordsUpdatedAt,
    incoming.coordsUpdatedAt,
    tie,
  )
    ? incoming
    : local
  return { ...content, lat, lng, coordsFetchedAt, placeMissingSince, coordsUpdatedAt }
}
