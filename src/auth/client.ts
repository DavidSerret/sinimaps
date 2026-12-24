/** Conexion con Supabase. Se carga aparte: en modo local no se descarga nada. */
import type { SupabaseClient } from '@supabase/supabase-js'

import type { AuthCallback } from './callback'
import type { SupabaseConfig } from './config'
import { authMessage } from './messages'

/** Donde guarda la sesion el cliente, para que siga abierta al volver. */
const STORAGE_KEY = 'sinimaps.auth'

export interface Connection {
  client: SupabaseClient
  /** Por que no ha servido la vuelta de Google o del correo, o `null`. */
  callbackError: string | null
  /** Se ha entrado para cambiar una contrasena olvidada. */
  recovering: boolean
}

/**
 * De quien es la sesion guardada, o `null` si no hay ninguna.
 *
 * Permite mostrarla abierta al instante y sin red: el cliente tarda en cargarse y,
 * si el token ha caducado, necesita conexion para renovarlo.
 */
export function readStoredUser(): { userId: string; email: string } | null {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as {
      user?: { id?: unknown; email?: unknown }
    } | null
    const { id, email } = stored?.user ?? {}
    return typeof id === 'string'
      ? { userId: id, email: typeof email === 'string' ? email : '' }
      : null
  } catch {
    return null
  }
}

export async function connect(
  { url, anonKey }: SupabaseConfig,
  callback: AuthCallback | null,
): Promise<Connection> {
  const { createClient } = await import('@supabase/supabase-js')
  const client = createClient(url, anonKey, {
    auth: {
      storageKey: STORAGE_KEY,
      persistSession: true,
      autoRefreshToken: true,
      // De Google y del correo se vuelve con un codigo de un solo uso en vez de con
      // la propia sesion, que quedaria en el historial.
      flowType: 'pkce',
      // La direccion ya la ha leido y limpiado `takeAuthCallback`.
      detectSessionInUrl: false,
    },
  })

  if (callback === null) {
    return { client, callbackError: null, recovering: false }
  }
  if (callback.kind === 'error') {
    return { client, callbackError: authMessage({ code: callback.errorCode }), recovering: false }
  }

  // El cliente distingue la recuperacion de un inicio normal con este evento.
  let recovering = false
  const { data } = client.auth.onAuthStateChange((event) => {
    recovering ||= event === 'PASSWORD_RECOVERY'
  })
  const { error } = await client.auth.exchangeCodeForSession(callback.code)
  data.subscription.unsubscribe()
  return { client, callbackError: error === null ? null : authMessage(error), recovering }
}
