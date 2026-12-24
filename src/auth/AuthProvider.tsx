/**
 * Mantiene la sesion de Supabase, que sigue abierta entre visitas.
 *
 * Nada de la app espera por ella: mientras se comprueba, si falla o si no hay
 * configuracion, todo sigue funcionando con los datos locales.
 */
import type { Session as SupabaseSession, SupabaseClient } from '@supabase/supabase-js'
import type { ReactNode } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'

import type { Auth, Session } from './authContext'
import { AuthContext } from './authContext'
import type { AuthCallback } from './callback'
import type { Connection } from './client'
import { connect, readStoredUser } from './client'
import { readSupabaseConfig } from './config'
import { CONFIRMATION_PENDING, authMessage } from './messages'

/** Adonde se vuelve. Tiene que estar en la lista de Redirect URLs del proyecto. */
function returnUrl(): string {
  return new URL(import.meta.env.BASE_URL, window.location.origin).href
}

function toSession(session: SupabaseSession | null): Session {
  return session === null
    ? { status: 'signedOut' }
    : { status: 'signedIn', userId: session.user.id, email: session.user.email ?? '' }
}

function storedSession(): Session {
  const user = readStoredUser()
  return user === null ? { status: 'signedOut' } : { status: 'signedIn', ...user }
}

interface AuthProviderProps {
  /** Lo que traia la direccion si se vuelve de Google o del correo. */
  callback?: AuthCallback | null
  children: ReactNode
}

export function AuthProvider({ callback = null, children }: AuthProviderProps) {
  const [config] = useState(readSupabaseConfig)
  const [session, setSession] = useState<Session>(() => {
    if (config === null) {
      return { status: 'disabled' }
    }
    return callback === null ? storedSession() : { status: 'loading' }
  })
  const [callbackError, setCallbackError] = useState<string | null>(null)
  const [recovering, setRecovering] = useState(false)
  // Una sola conexion aunque el efecto se repita: el codigo de vuelta solo se
  // puede canjear una vez.
  const connection = useRef<Promise<Connection> | null>(null)

  useEffect(() => {
    if (config === null) {
      return
    }
    let active = true
    let unsubscribe: (() => void) | undefined

    const open = async () => {
      connection.current ??= connect(config, callback)
      const opened = await connection.current
      if (!active) {
        return
      }
      setCallbackError(opened.callbackError)
      setRecovering(opened.recovering)

      const { data: listener } = opened.client.auth.onAuthStateChange((event, next) => {
        // La inicial se lee abajo, que ademas dice si ha fallado la red.
        if (event !== 'INITIAL_SESSION') {
          setSession(toSession(next))
          setCallbackError(null)
        }
      })
      unsubscribe = () => {
        listener.subscription.unsubscribe()
      }

      const { data, error } = await opened.client.auth.getSession()
      // El efecto se ha podido limpiar durante la espera.
      if (active) {
        // Sin red no se puede renovar el token, pero la sesion no se ha cerrado.
        setSession(
          error?.name === 'AuthRetryableFetchError' ? storedSession() : toSession(data.session),
        )
      }
    }

    open().catch((cause: unknown) => {
      console.error('No se ha podido preparar el inicio de sesion:', cause)
      if (active) {
        setSession(storedSession())
      }
    })

    return () => {
      active = false
      unsubscribe?.()
    }
  }, [callback, config])

  const actions = useMemo(() => {
    const run = async (action: (client: SupabaseClient) => Promise<string | null>) => {
      try {
        const opened = await connection.current
        return opened === null ? authMessage({}) : await action(opened.client)
      } catch (cause) {
        console.error('Ha fallado una operacion de la cuenta:', cause)
        return authMessage({})
      }
    }

    return {
      signInWithGoogle: () =>
        run(async ({ auth }) => {
          const { error } = await auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo: returnUrl() },
          })
          return error && authMessage(error)
        }),
      signIn: (email, password) =>
        run(async ({ auth }) => {
          const { error } = await auth.signInWithPassword({ email, password })
          return error && authMessage(error)
        }),
      signUp: (email, password) =>
        run(async ({ auth }) => {
          const { data, error } = await auth.signUp({
            email,
            password,
            options: { emailRedirectTo: returnUrl() },
          })
          if (error !== null) {
            return authMessage(error)
          }
          return data.session === null ? CONFIRMATION_PENDING : null
        }),
      requestPasswordReset: (email) =>
        run(async ({ auth }) => {
          const { error } = await auth.resetPasswordForEmail(email, { redirectTo: returnUrl() })
          return error && authMessage(error)
        }),
      setPassword: (password) =>
        run(async ({ auth }) => {
          const { error } = await auth.updateUser({ password })
          if (error !== null) {
            return authMessage(error)
          }
          setRecovering(false)
          return null
        }),
      signOut: async () => {
        await run(async ({ auth }) => {
          // `local` borra la sesion de aqui aunque no haya red, y no cierra las demas.
          await auth.signOut({ scope: 'local' })
          return null
        })
        setRecovering(false)
      },
      getClient: async () => {
        try {
          return (await connection.current)?.client ?? null
        } catch {
          // Ya se ha avisado al conectar.
          return null
        }
      },
    } satisfies Partial<Auth>
  }, [])

  const value = useMemo(
    () => ({ session, callbackError, recovering, ...actions }),
    [actions, callbackError, recovering, session],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
