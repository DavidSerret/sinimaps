/** Observa la red y la carga de Google Maps. Va dentro de `APIProvider`. */
import { APILoadingStatus, useApiLoadingStatus } from '@vis.gl/react-google-maps'
import type { ReactNode } from 'react'
import { useMemo, useSyncExternalStore } from 'react'

import type { Connectivity } from './connectivityContext'
import { ConnectivityContext } from './connectivityContext'

function subscribe(onChange: () => void): () => void {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

function toGoogleState(status: string): Connectivity['google'] {
  switch (status) {
    case APILoadingStatus.LOADED:
      return 'ready'
    case APILoadingStatus.FAILED:
    case APILoadingStatus.AUTH_FAILURE:
      return 'failed'
    default:
      return 'loading'
  }
}

export function ConnectivityProvider({ children }: { children: ReactNode }) {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine)
  const google = toGoogleState(useApiLoadingStatus())

  const value = useMemo(() => ({ online, google }), [online, google])

  return <ConnectivityContext.Provider value={value}>{children}</ConnectivityContext.Provider>
}
