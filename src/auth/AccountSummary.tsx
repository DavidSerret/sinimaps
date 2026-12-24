/** La cuenta, al pie de la lista. No aparece si no hay Supabase configurado. */
import { UserRound } from 'lucide-react'

import { useAuth } from './authContext'

export function AccountSummary({ onOpen }: { onOpen: () => void }) {
  const { session } = useAuth()
  if (session.status === 'disabled') {
    return null
  }

  const signedIn = session.status === 'signedIn'
  return (
    <section aria-label="Cuenta" className="border-t border-slate-200 p-4">
      <h3 className="text-sm font-semibold text-slate-700">Cuenta</h3>
      <p className="mt-1 text-xs break-words text-slate-500">
        {signedIn
          ? `Sesión iniciada como ${session.email}.`
          : 'Opcional. Sirve para tener tus spots en todos tus dispositivos.'}
      </p>
      <button
        type="button"
        onClick={onOpen}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        <UserRound aria-hidden className="size-4" />
        {signedIn ? 'Ver cuenta' : 'Iniciar sesión'}
      </button>
    </section>
  )
}
