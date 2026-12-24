/** Entrar con Google o con contrasena, recuperarla y cerrar la sesion. */
import type { ReactNode } from 'react'
import { useState } from 'react'

import { useConnectivity } from '../connectivity/connectivityContext'
import { FlowPanel } from '../spots/FlowPanel'
import { SyncDetails } from '../sync/SyncDetails'
import { GoogleLogo } from './GoogleLogo'
import { useAuth } from './authContext'

/** Supabase admite 6; se piden mas porque el registro no confirma el correo. */
const MIN_PASSWORD = 8

const PRIMARY =
  'w-full rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300'
const SECONDARY =
  'w-full rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50'
const LINK = 'font-medium text-sky-700 hover:underline'
const FIELD =
  'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 focus:outline-none'

function ErrorMessage({ children }: { children: string | null }) {
  return (
    children !== null && (
      <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
        {children}
      </p>
    )
  )
}

function PasswordField({ label, isNew }: { label: string; isNew: boolean }) {
  const [visible, setVisible] = useState(false)
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700">
        {label}
        <input
          type={visible ? 'text' : 'password'}
          name="password"
          required
          // Al entrar no se exige: la contrasena ya existe, sea como sea.
          minLength={isNew ? MIN_PASSWORD : undefined}
          autoComplete={isNew ? 'new-password' : 'current-password'}
          className={FIELD}
        />
      </label>
      <label className="mt-2 flex items-center gap-2 text-xs text-slate-600">
        <input
          type="checkbox"
          checked={visible}
          onChange={(event) => {
            setVisible(event.target.checked)
          }}
          className="size-4 accent-sky-600"
        />
        Mostrar contraseña
      </label>
      {isNew && <p className="mt-1 text-xs text-slate-500">Al menos {MIN_PASSWORD} caracteres.</p>}
    </div>
  )
}

interface AccountFormProps {
  submitLabel: string
  onSubmit: (values: { email: string; password: string }) => Promise<string | null>
  onDone?: () => void
  children: ReactNode
}

/** Un formulario con su espera y su error. Los campos se leen al enviarlo. */
function AccountForm({ submitLabel, onSubmit, onDone, children }: AccountFormProps) {
  const { online } = useConnectivity()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (form: HTMLFormElement) => {
    const data = new FormData(form)
    const text = (name: string) => {
      const value = data.get(name)
      return typeof value === 'string' ? value : ''
    }
    setBusy(true)
    setError(null)
    const failure = await onSubmit({ email: text('email').trim(), password: text('password') })
    setBusy(false)
    setError(failure)
    if (failure === null) {
      onDone?.()
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void submit(event.currentTarget)
      }}
      className="space-y-4"
    >
      <ErrorMessage>{error}</ErrorMessage>
      {children}
      <button type="submit" disabled={busy || !online} className={PRIMARY}>
        {busy ? 'Un momento...' : submitLabel}
      </button>
    </form>
  )
}

function EmailField() {
  return (
    <label className="block text-sm font-medium text-slate-700">
      Correo
      <input type="email" name="email" required autoComplete="email" className={FIELD} />
    </label>
  )
}

function SignIn() {
  const { online } = useConnectivity()
  const { callbackError, signIn, signInWithGoogle, signUp, requestPasswordReset } = useAuth()
  const [mode, setMode] = useState<'signIn' | 'signUp' | 'reset' | 'resetSent'>('signIn')
  const [googleError, setGoogleError] = useState<string | null>(null)

  const link = (target: typeof mode, text: string) => (
    <button
      type="button"
      onClick={() => {
        setMode(target)
      }}
      className={LINK}
    >
      {text}
    </button>
  )

  if (mode === 'resetSent') {
    return (
      <>
        <p role="status" className="text-sm text-slate-700">
          Si ese correo tiene cuenta, te llegará un mensaje para elegir otra contraseña. Ábrelo en
          este mismo navegador. Si no aparece, mira en el correo no deseado.
        </p>
        <p className="text-sm">{link('signIn', 'Volver')}</p>
      </>
    )
  }

  if (mode === 'reset') {
    return (
      <>
        <p className="text-sm text-slate-600">
          Te enviaremos un correo para elegir otra contraseña. También sirve para ponerle una a una
          cuenta creada con Google.
        </p>
        <AccountForm
          submitLabel="Enviar correo"
          onSubmit={({ email }) => requestPasswordReset(email)}
          onDone={() => {
            setMode('resetSent')
          }}
        >
          <EmailField />
        </AccountForm>
        <p className="text-sm">{link('signIn', 'Volver')}</p>
      </>
    )
  }

  const creating = mode === 'signUp'
  return (
    <>
      <ErrorMessage>{googleError ?? callbackError}</ErrorMessage>
      <button
        type="button"
        disabled={!online}
        onClick={() => {
          void signInWithGoogle().then(setGoogleError)
        }}
        className="flex w-full items-center justify-center gap-3 rounded-lg border border-slate-400 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <GoogleLogo />
        Continuar con Google
      </button>
      {!online && <p className="text-xs text-slate-500">Necesitas conexión para iniciar sesión.</p>}
      <p className="flex items-center gap-3 text-xs text-slate-500 before:h-px before:flex-1 before:bg-slate-200 after:h-px after:flex-1 after:bg-slate-200">
        o con tu correo
      </p>

      {/* La clave separa los dos formularios: el error de uno no pasa al otro. */}
      <AccountForm
        key={mode}
        submitLabel={creating ? 'Crear cuenta' : 'Entrar'}
        onSubmit={({ email, password }) =>
          creating ? signUp(email, password) : signIn(email, password)
        }
      >
        <EmailField />
        <PasswordField label="Contraseña" isNew={creating} />
      </AccountForm>

      <div className="flex flex-wrap justify-between gap-x-4 gap-y-2 text-sm">
        {creating
          ? link('signIn', 'Ya tengo cuenta')
          : link('signUp', 'Crear una cuenta con contraseña')}
        {!creating && link('reset', 'He olvidado la contraseña')}
      </div>
    </>
  )
}

export function AccountPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { session, recovering, setPassword, signOut } = useAuth()
  if (!open || session.status === 'disabled') {
    return null
  }

  const signedIn = session.status === 'signedIn'
  const choosing = signedIn && recovering
  const title = choosing ? 'Contraseña nueva' : signedIn ? 'Cuenta' : 'Iniciar sesión'

  return (
    <FlowPanel label="Cuenta" title={title} onClose={onClose}>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {session.status === 'loading' && (
          <p role="status" className="text-sm text-slate-600">
            Iniciando sesión...
          </p>
        )}
        {session.status === 'signedOut' && <SignIn />}
        {choosing && (
          <AccountForm
            submitLabel="Guardar contraseña"
            onSubmit={({ password }) => setPassword(password)}
          >
            <PasswordField label="Contraseña nueva" isNew />
          </AccountForm>
        )}
        {signedIn && !choosing && (
          <>
            <p className="text-sm text-slate-700">
              Sesión iniciada como <strong className="break-words">{session.email}</strong>. Seguirá
              abierta en este navegador hasta que la cierres.
            </p>
            <SyncDetails />
            <button
              type="button"
              onClick={() => {
                void signOut()
              }}
              className={SECONDARY}
            >
              Cerrar sesión en este dispositivo
            </button>
          </>
        )}
        <p className="border-t border-slate-200 pt-4 text-xs text-slate-500">
          {signedIn
            ? 'Tus spots se guardan en este navegador y se copian a tu cuenta. Las fotos todavía no se sincronizan. Al cerrar la sesión, lo que hay aquí se queda.'
            : 'No hace falta cuenta para usar la app. Sirve para tener los mismos spots en todos tus dispositivos: al entrar, los de aquí se suman a los de tu cuenta.'}
        </p>
      </div>
    </FlowPanel>
  )
}
