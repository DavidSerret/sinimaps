/**
 * Si lo que se ve es completo o degradado: contrato y hook.
 *
 * Son dos preguntas distintas. `online` es lo que dice el navegador, que solo
 * sabe si hay red; `google` es si Google Maps ha llegado a cargar. Se puede
 * tener red y no tener mapa: al arrancar sin conexion y recuperarla despues,
 * hay que recargar para que Google vuelva a intentarlo.
 */
import { createContext, useContext } from 'react'

export interface Connectivity {
  online: boolean
  google: 'loading' | 'ready' | 'failed'
}

export const ConnectivityContext = createContext<Connectivity>({ online: true, google: 'ready' })

export function useConnectivity(): Connectivity {
  return useContext(ConnectivityContext)
}

/** `true` si falta algo de lo que deberia verse. */
export function isDegraded({ online, google }: Connectivity): boolean {
  return !online || google === 'failed'
}
