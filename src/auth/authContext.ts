/** Estado de la sesion: contrato y hook. */
import type { SupabaseClient } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'

export type Session =
  /** Sin Supabase configurado: solo modo local. */
  | { status: 'disabled' }
  /** Volviendo de Google o del correo. */
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; userId: string; email: string }

/** Devuelve el error para el usuario, o `null` si ha ido bien. */
export type AuthAction<Args extends unknown[]> = (...args: Args) => Promise<string | null>

export interface Auth {
  session: Session
  /** Por que no ha servido la vuelta de Google o del correo. */
  callbackError: string | null
  /** Hay que elegir una contrasena nueva: se ha entrado desde el correo. */
  recovering: boolean
  /** Sale hacia Google; si va bien, la pagina se abandona. */
  signInWithGoogle: AuthAction<[]>
  signIn: AuthAction<[email: string, password: string]>
  signUp: AuthAction<[email: string, password: string]>
  /** Envia el correo para elegir otra contrasena. */
  requestPasswordReset: AuthAction<[email: string]>
  setPassword: AuthAction<[password: string]>
  /** Cierra la sesion solo en este dispositivo. No toca los datos locales. */
  signOut: () => Promise<void>
  /** Para la sincronizacion. `null` si no se ha podido cargar. */
  getClient: () => Promise<SupabaseClient | null>
}

const nothing = () => Promise.resolve(null)

export const AuthContext = createContext<Auth>({
  session: { status: 'disabled' },
  callbackError: null,
  recovering: false,
  signInWithGoogle: nothing,
  signIn: nothing,
  signUp: nothing,
  requestPasswordReset: nothing,
  setPassword: nothing,
  signOut: () => Promise.resolve(),
  getClient: nothing,
})

export function useAuth(): Auth {
  return useContext(AuthContext)
}
